// Integración con la API de Claude (Anthropic) para:
//  1) reconocer alimentos en una foto o descripción y estimar raciones y nutrientes;
//  2) analizar el entrenamiento y la nutrición del usuario.
// Requiere ANTHROPIC_API_KEY en el entorno del servidor. Nunca se expone al navegador.

import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { FoodAnalysisSchema, TrainingAnalysisSchema } from '../ai-schemas.js';
import { normalizeFoodAnalysis } from '../ai-normalize.js';

export const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';

export function isAIConfigured() {
    return Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);
}

let cachedClient = null;
export function getClient() {
    if (!isAIConfigured()) return null;
    cachedClient ??= new Anthropic({ timeout: 90_000, maxRetries: 2 });
    return cachedClient;
}

export class AIError extends Error {
    constructor(message, status = 500) {
        super(message);
        this.status = status;
    }
}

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

async function structuredCall({ client, system, content, schema, effort }) {
    const c = client ?? getClient();
    if (!c) throw new AIError('La IA no está configurada en el servidor (falta ANTHROPIC_API_KEY).', 503);
    let response;
    try {
        response = await c.beta.messages.parse({
            model: MODEL,
            max_tokens: 16000,
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system,
            output_config: { effort, format: betaZodOutputFormat(schema) },
            messages: [{ role: 'user', content }]
        });
    } catch (err) {
        console.error('[ai] request failed:', err?.status, err?.message);
        throw mapError(err);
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
