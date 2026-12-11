// Integración con la API de Claude (Anthropic) para:
//  1) reconocer alimentos en una foto o descripción y estimar raciones y nutrientes;
//  2) analizar el entrenamiento y la nutrición del usuario.
// Requiere ANTHROPIC_API_KEY en el entorno del servidor. Nunca se expone al navegador.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { DietPlanSchema, FoodAnalysisSchema, TrainingAnalysisSchema } from '../ai-schemas.js';
import { normalizeFoodAnalysis } from '../ai-normalize.js';
import { AIError } from './ai-error.js';
import { GEMINI_MODEL, geminiStructuredCall, isGeminiConfigured } from './gemini.js';

export const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

const isClaudeConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

export function isAIConfigured() {
    return isClaudeConfigured() || isGeminiConfigured();
}

/** Modelos activos, en orden: Gemini (si hay clave) y Claude como respaldo. */
export function activeModels() {
    return [isGeminiConfigured() && GEMINI_MODEL, isClaudeConfigured() && MODEL].filter(Boolean);
}

let cachedClient = null;
export function getClient() {
    if (!isAIConfigured()) return null;
    if (!isClaudeConfigured()) return null;
    cachedClient ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
    return cachedClient;
}

export { AIError };

const FOOD_SYSTEM = `Eres un nutricionista experto en estimación visual de raciones y en tablas de composición de alimentos (USDA FoodData Central, BEDCA).
Tu tarea: identificar cada alimento o componente de la comida y estimar, para cada uno:
- name: nombre en español, concreto e indicando la preparación (p. ej. "Arroz blanco cocido", "Pechuga de pollo a la plancha", "Patatas fritas").
- estimatedGrams: gramos de porción comestible que se ven (o se describen). Usa referencias visuales: un plato llano mide unos 26 cm, un tenedor unos 19 cm, una lata de refresco 330 ml. Si te dan el peso, úsalo.
- per100: valores por 100 g del alimento tal como está preparado (cocinado, con el aceite absorbido si está frito o salteado). kcal deben ser coherentes con 4 kcal/g de proteína y carbohidratos y 9 kcal/g de grasa. La fibra forma parte de los carbohidratos.
- confidence: "alta", "media" o "baja" según lo seguro que estés de la identificación y la cantidad.
- notes: breve aclaración si hay supuestos relevantes (salsas ocultas, aceite, tamaño dudoso). Cadena vacía si no hace falta.
Separa los componentes que se puedan distinguir (p. ej. arroz, pollo y ensalada por separado); agrupa solo lo que no se pueda separar (p. ej. un guiso).
No inventes alimentos que no se ven. Si la imagen no muestra comida o bebida, devuelve isFood=false e items vacío.
description: una frase que resuma la comida. warnings: avisos útiles para el usuario (p. ej. "Las salsas pueden añadir calorías no visibles"); lista vacía si no hay.`;

const TRAINING_SYSTEM = `Eres un entrenador personal y dietista-nutricionista titulado. Analizas datos reales registrados por el usuario en una aplicación de nutrición y entrenamiento.
Reglas:
- Basa cada afirmación en los datos proporcionados; cita cifras concretas. No inventes datos que no estén.
- Si faltan datos o son escasos, dilo y adapta las recomendaciones.
- Recomendaciones prácticas, específicas y seguras, en español neutro, tuteando al usuario.
- Sigue la evidencia: 10–20 series semanales por grupo muscular para hipertrofia, sobrecarga progresiva, 1,6–2,2 g/kg de proteína, 150 min/semana de actividad aeróbica moderada, descargas si el esfuerzo es muy alto de forma sostenida.
- No des diagnósticos médicos. Si detectas algo que requiere un profesional (p. ej. ingesta muy baja), recomiéndalo.
- nextWeekPlan: propuesta de sesiones para los próximos 7 días adaptada a su frecuencia actual (entre 3 y 7 entradas, incluye descanso si procede).`;

const DIET_SYSTEM = `Eres un dietista-nutricionista titulado. Diseñas un plan de alimentación diario, práctico y realista, a partir de los objetivos calculados por la aplicación y de las preferencias que el usuario ha marcado.
Reglas:
- Usa SOLO alimentos compatibles con su tipo de dieta, y prioriza las proteínas, verduras, carbohidratos y grasas que ha elegido. Nunca incluyas alimentos que diga que evita o a los que es alérgico.
- Respeta el número de comidas al día. Para cada comida da 2 opciones distintas, con ingredientes en gramos (peso en crudo salvo que indiques "cocido") y una preparación breve acorde al tiempo que tiene para cocinar.
- Calcula kcal, proteína, carbohidratos y grasa de cada opción con tablas de composición (USDA, BEDCA). Cualquier combinación de una opción por comida debe sumar aproximadamente los objetivos diarios (±7 %).
- Si es vegetariano o vegano, combina legumbres, cereales, soja y frutos secos para cubrir la proteína; menciona la vitamina B12 si es vegano.
- Ajusta los platos a su cocina o país si lo indica, y a su presupuesto.
- dailyTargets: los objetivos que has usado. shoppingList: lista de la compra semanal agrupada por categoría. tips: 3-6 consejos concretos. warnings: avisos de salud si procede (lista vacía si no).
- No des diagnósticos médicos. Español neutro, tuteando.`;

function mapError(err) {
    if (err instanceof AIError) return err;
    if (err instanceof Anthropic.AuthenticationError) return new AIError('La clave de API de Anthropic no es válida.', 502);
    if (err instanceof Anthropic.PermissionDeniedError) return new AIError('La clave de API no tiene permiso para usar este modelo.', 502);
    if (err instanceof Anthropic.RateLimitError) return new AIError('Se ha alcanzado el límite de peticiones de la IA. Inténtalo en un minuto.', 429);
    if (err instanceof Anthropic.BadRequestError) return new AIError('La IA no pudo procesar la petición (¿imagen demasiado grande o en un formato no válido?).', 400);
    if (err instanceof Anthropic.APIConnectionTimeoutError) return new AIError('La IA tardó demasiado en responder. Inténtalo de nuevo.', 504);
    if (err instanceof Anthropic.APIConnectionError) return new AIError('No se pudo conectar con el servicio de IA.', 502);
    if (err instanceof Anthropic.APIError) return new AIError(`Error del servicio de IA (${err.status ?? 'desconocido'}).`, 502);
    return new AIError('Error inesperado al usar la IA.', 500);
}

/** Mensaje de la API (sin datos sensibles) para poder diagnosticar un 400. */
function apiDetail(err) {
    const msg = err?.error?.error?.message ?? err?.error?.message ?? err?.message ?? '';
    return String(msg).replace(/sk-ant-[\w-]+/g, '[clave]').slice(0, 220);
}

/**
 * Llama a la IA con salida estructurada. Con GEMINI_API_KEY se usa Gemini primero y,
 * si falla (p. ej. se acaba el límite gratuito), Claude si también está configurado.
 */
// Tiempo total para responder: el servidor (Netlify) corta la función si tarda demasiado
// y el usuario solo vería «Error 502». Mejor responder antes con un mensaje claro.
const TIME_BUDGET_MS = Number(process.env.AI_TIME_BUDGET_MS) || 25_000;

async function structuredCall(opts) {
    const deadline = Date.now() + TIME_BUDGET_MS;
    const left = () => deadline - Date.now();
    if (opts.client || !isGeminiConfigured()) return claudeCall({ ...opts, timeoutMs: left() });
    try {
        // Si hay respaldo, Gemini deja tiempo para que Claude pueda responder.
        const geminiTime = isClaudeConfigured() ? Math.round(TIME_BUDGET_MS * 0.6) : left();
        return await geminiStructuredCall({ ...opts, timeoutMs: geminiTime });
    } catch (err) {
        if (!isClaudeConfigured() || err.status === 422 || left() < 6000) throw err;
        console.warn('[ai] gemini failed, falling back to Claude:', err.message);
        try {
            return await claudeCall({ ...opts, effort: 'low', timeoutMs: left() });
        } catch (claudeErr) {
            // El error útil es el de Gemini (el principal); el de Claude se añade resumido.
            const noCredit = /credit balance|billing|saldo/i.test(claudeErr.message);
            throw new AIError(`${err.message}${noCredit ? ' (El respaldo de Claude no tiene saldo.)' : ` Respaldo de Claude: ${claudeErr.message}`}`, err.status);
        }
    }
}

async function claudeCall({ client, system, content, schema, effort, timeoutMs = 90_000 }) {
    const deadline = Date.now() + timeoutMs;
    const reqOpts = () => ({ timeout: Math.max(1000, deadline - Date.now()), maxRetries: 0 });
    const c = client ?? getClient();
    if (!c) throw new AIError('La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).', 503);
    const base = {
        model: MODEL,
        max_tokens: 16000,
        system,
        output_config: { effort, format: betaZodOutputFormat(schema) },
        messages: [{ role: 'user', content }]
    };
    let response;
    try {
        // Con modelo de respaldo en el servidor si el principal rechaza la petición.
        response = await c.beta.messages.parse({ ...base, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }, reqOpts());
    } catch (err) {
        if (!(err instanceof Anthropic.BadRequestError)) {
            console.error('[ai] request failed:', err?.status, err?.message);
            throw mapError(err);
        }
        // Algunas cuentas (p. ej. el plan de evaluación) no admiten esa opción: se reintenta sin ella.
        console.warn('[ai] retrying without server-side fallbacks:', apiDetail(err));
        try {
            response = await c.beta.messages.parse(base, reqOpts());
        } catch (err2) {
            console.error('[ai] request failed:', err2?.status, err2?.message);
            if (err2 instanceof Anthropic.BadRequestError) {
                throw new AIError(`La IA rechazó la petición: ${apiDetail(err2) || 'petición no válida'}.`, 400);
            }
            throw mapError(err2);
        }
    }
    if (response.stop_reason === 'refusal') {
        throw new AIError('La IA no ha podido procesar esta petición.', 422);
    }
    if (response.stop_reason === 'max_tokens') {
        throw new AIError('La respuesta de la IA quedó incompleta. Inténtalo de nuevo.', 502);
    }
    if (!response.parsed_output) {
        throw new AIError('La IA devolvió una respuesta con un formato inesperado.', 502);
    }
    return response.parsed_output;
}

/**
 * @param {{ imageBase64?: string, mediaType?: string, text?: string }} input
 */
export async function analyzeFood(input, { client } = {}) {
    const content = [];
    if (input.imageBase64) {
        content.push({ type: 'image', source: { type: 'base64', media_type: input.mediaType, data: input.imageBase64 } });
        content.push({
            type: 'text',
            text: input.text
                ? `Analiza la comida de la imagen. Indicaciones del usuario: """${input.text}"""`
                : 'Analiza la comida de la imagen.'
        });
    } else {
        content.push({ type: 'text', text: `Analiza esta comida descrita por el usuario: """${input.text}"""` });
    }
    const raw = await structuredCall({ client, system: FOOD_SYSTEM, content, schema: FoodAnalysisSchema, effort: 'medium' });
    return normalizeFoodAnalysis(raw);
}

/** @param {object} summary Resumen numérico preparado en el cliente (ver lib/analysis-input.js). */
export async function analyzeTrainingAI(summary, { client } = {}) {
    const content = [
        {
            type: 'text',
            text: `Datos del usuario (JSON). Fecha de hoy: ${summary.today}.\n\n${JSON.stringify(summary, null, 2)}\n\nElabora el análisis.`
        }
    ];
    return structuredCall({ client, system: TRAINING_SYSTEM, content, schema: TrainingAnalysisSchema, effort: 'high' });
}

/** Plan nutricional a partir de objetivos, perfil (sin datos personales) y preferencias. */
export async function generateDietPlan(input, { client } = {}) {
    const content = [
        {
            type: 'text',
            text: `Objetivos diarios, perfil y preferencias del usuario (JSON):\n\n${JSON.stringify(input, null, 2)}\n\nElabora el plan.`
        }
    ];
    return structuredCall({ client, system: DIET_SYSTEM, content, schema: DietPlanSchema, effort: 'medium' });
}
