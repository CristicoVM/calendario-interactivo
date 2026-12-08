# NutriFit — nutrición y entrenamiento

Aplicación web (Next.js, pensada primero para el móvil) para registrar comidas, entrenamientos y peso, con objetivos nutricionales calculados, gráficas de progreso, calendario y análisis con IA (Claude):

- reconocimiento de alimentos a partir de una foto o de una descripción;
- análisis del entrenamiento.

## Funciones

| Área | Qué hace |
|---|---|
| **Perfil y objetivos** | Asistente inicial de 5 pasos. Calcula: <br>• Metabolismo basal (Mifflin-St Jeor). <br>• Gasto diario (TDEE) según el nivel de actividad. <br>• Déficit o superávit según el ritmo elegido, limitado al 25 % / 15 % del TDEE y con mínimos de 1200 / 1500 kcal. <br>• Proteína por kg, ajustada si el IMC supera 30. <br>• Grasa al 27 %; los carbohidratos completan el resto. <br>• Fibra y agua. <br>Los objetivos se pueden personalizar. |
| **Comidas** | Cuatro formas de añadir alimentos: <br>• **Buscar** en una base de unos 150 alimentos con valores por 100 g (USDA/BEDCA), sin distinguir tildes y con raciones típicas. <br>• **Foto** (cámara o galería) analizada por IA. <br>• **Describir** en texto lo que comiste, también analizado por IA. <br>• **Manual**, con validación de coherencia energética (Atwater). <br>Además: alimentos propios, editar o borrar con deshacer, y copiar las comidas del día anterior. |
| **Revisión de IA** | La IA nunca guarda nada directamente. Muestra cada alimento detectado con su confianza, y puedes: <br>• corregir los gramos y los valores; <br>• sustituirlos por los de la base de datos; <br>• desmarcar alimentos antes de añadirlos. |
| **Entrenos** | Fuerza: ejercicios, series, repeticiones, peso y RPE; las series se rellenan con la última sesión. <br>Cardio: actividad, duración, distancia y ritmo. <br>Calorías estimadas con MET netos; 1RM estimado con Epley; repetir un entreno; ejercicios propios. |
| **Progreso** | **Peso:** gráfica con media de 7 registros, ritmo semanal e IMC. <br>**Nutrición:** calorías frente al objetivo y reparto de macros. <br>**Entreno:** series semanales por músculo, frecuencia, progresiones y hallazgos por reglas. <br>Botón de **análisis con IA**; el resultado se guarda en un historial. |
| **Calendario** | Vista mensual con el estado de cada día (dentro / por debajo / por encima del objetivo) y marca de entreno, más el detalle del día. |
| **Ajustes** | Editar el perfil y los objetivos; sumar o no las calorías del ejercicio; exportar e importar en JSON; datos de ejemplo; borrar todo. |

Además:
- **Interfaz:** modo claro y oscuro automático; se puede instalar como app (manifest).
- **Accesibilidad:**
  - foco atrapado en las hojas modales y cierre con Escape;
  - tabla oculta para lectores de pantalla en cada gráfica;
  - estados indicados siempre con icono o texto, no solo con color.

## Puesta en marcha

Requisitos: Node.js 20 o superior.

```bash
npm install
cp .env.example .env.local   # y rellena ANTHROPIC_API_KEY (opcional, solo para IA)
npm run dev                  # http://localhost:3000
```

Producción:

```bash
npm run build
npm start
```

Sin clave de API todo funciona salvo las funciones de IA. En ese caso, la interfaz muestra un aviso en el lugar de esas funciones.

### Configurar la IA

1. Crea una clave en [console.anthropic.com](https://console.anthropic.com) (API Keys). El uso de la API se factura por consumo.
2. Define la variable de entorno `ANTHROPIC_API_KEY`:
   - **En local:** en `.env.local`.
   - **En Netlify:** en *Site configuration → Environment variables*, y vuelve a desplegar.
3. Variables opcionales:
   - `ANTHROPIC_MODEL`: por defecto `claude-opus-5-5`.
   - `AI_RATE_LIMIT_PER_MINUTE`: por defecto 15 peticiones por minuto e IP.

Para comprobar que la clave se detecta, abre `GET /api/ai/status`; debe devolver `{ "configured": true, ... }`.

## Pruebas

```bash
npm test            # 209 pruebas unitarias (vitest)
npm run build
npm run test:e2e    # 38 pruebas end-to-end con Playwright (19 escenarios × móvil Pixel 7 y escritorio)
```

**Pruebas unitarias.** Cubren:
- las fórmulas nutricionales y de entrenamiento;
- la coherencia de toda la base de alimentos;
- las transformaciones y validaciones del estado;
- la integración de IA con un cliente simulado: esquema, normalización, errores y que no se envíe el nombre del usuario.

**Pruebas end-to-end.** Recorren la app real en el navegador: onboarding, búsqueda y registro de comidas, flujo de foto con la IA simulada, entrenos, progreso, calendario, ajustes e importación/exportación.

> Las llamadas reales a la API de Claude no forman parte de las pruebas automáticas. En ellas, la IA siempre está simulada.

## Arquitectura

```
app/                 Páginas (App Router): Hoy, Comidas, Entrenos, Progreso, Calendario, Ajustes
app/api/ai/*         Rutas de servidor: status, food (foto/texto), training
components/          UI (ui.jsx = sistema de componentes), hojas de comida y entreno, gráficas SVG
lib/nutrition.js     Fórmulas nutricionales (BMR, TDEE, objetivos, Atwater, tendencias)
lib/training.js      Ejercicios, MET, 1RM, volumen y análisis por reglas
lib/foods-db.js      Base de alimentos y búsqueda
lib/state.js         Estado y transformaciones puras con validación
lib/store.js         Persistencia en localStorage (sincronizada entre pestañas)
lib/server/          Cliente de Claude, salida estructurada con zod, límite de peticiones
tests/unit, tests/e2e
```

**Cómo funciona la IA:**
- Las imágenes se comprimen en el navegador (máximo 1568 px, JPEG) antes de enviarse.
- La respuesta del modelo se valida con un esquema zod. Después se normaliza: se acotan los valores y se recalculan las kcal incoherentes.
- El análisis de entreno envía solo un resumen numérico anónimo.

## Datos y privacidad

- Los datos se guardan **solo en el navegador** (`localStorage`). No hay cuentas ni sincronización entre dispositivos.
- Usa *Ajustes → Exportar* para hacer copias de seguridad.
- Las fotos y descripciones que analizas con IA se envían a la API de Anthropic a través del servidor de la app.

## Limitaciones conocidas

- No hay escáner de códigos de barras ni una base de productos de marca.
- El límite de peticiones de IA se guarda en memoria, por instancia del servidor. Con varias instancias o funciones serverless es orientativo.
- Las estimaciones nutricionales de la IA a partir de fotos son aproximadas y conviene revisarlas.
- La app no sustituye el consejo médico ni el de un dietista.
