# NutriFit — nutrición y entrenamiento

Aplicación web (Next.js, pensada primero para el móvil) para registrar comidas, entrenamientos y peso, con objetivos nutricionales calculados, gráficas de progreso, calendario y análisis con IA (Claude):

- reconocimiento de alimentos a partir de una foto o de una descripción;
- análisis del entrenamiento.

Además incluye cuentas con sincronización entre dispositivos, escáner de códigos de barras y dos funciones que la distinguen de otras apps: **gasto real adaptativo** y **Cierra tu día**.

## Funciones

| Área | Qué hace |
|---|---|
| **Perfil y objetivos** | Asistente inicial de 5 pasos. Calcula: <br>• Metabolismo basal (Mifflin-St Jeor). <br>• Gasto diario (TDEE) según el nivel de actividad. <br>• Déficit o superávit según el ritmo elegido, limitado al 25 % / 15 % del TDEE y con mínimos de 1200 / 1500 kcal. <br>• Proteína por kg, ajustada si el IMC supera 30. <br>• Grasa al 27 %; los carbohidratos completan el resto. <br>• Fibra y agua. <br>Los objetivos se pueden personalizar. |
| **Comidas** | Cuatro formas de añadir alimentos: <br>• **Buscar** en una base de unos 150 alimentos con valores por 100 g (USDA/BEDCA), sin distinguir tildes y con raciones típicas. <br>• **Foto** (cámara o galería) analizada por IA. <br>• **Describir** en texto lo que comiste, también analizado por IA. <br>• **Manual**, con validación de coherencia energética (Atwater). <br>Además: alimentos propios, editar o borrar con deshacer, y copiar las comidas del día anterior. |
| **Escáner de códigos de barras** | Cámara en vivo, foto de la etiqueta o código escrito a mano (EAN-8, EAN-13, UPC). <br>• Comprueba el dígito de control para descartar lecturas erróneas. <br>• Busca el producto en [Open Food Facts](https://world.openfoodfacts.org) (base abierta, sin clave) a través del servidor. <br>• Avisa si las calorías no cuadran con los macros o si faltan datos; en ese caso abre el formulario manual con lo que se sabe. <br>• Cada producto queda guardado: la siguiente vez se encuentra al instante y sin conexión. |
| **Revisión de IA** | La IA nunca guarda nada directamente. Muestra cada alimento detectado con su confianza, y puedes: <br>• corregir los gramos y los valores; <br>• sustituirlos por los de la base de datos; <br>• desmarcar alimentos antes de añadirlos. |
| **Entrenos** | Fuerza: ejercicios, series, repeticiones, peso y RPE; las series se rellenan con la última sesión. <br>Cardio: actividad, duración, distancia y ritmo. <br>Calorías estimadas con MET netos; 1RM estimado con Epley; repetir un entreno; ejercicios propios. <br>**Entreno recomendado:** propone empuje, tirón, pierna o cuerpo completo según las series de la semana y la recuperación (48 h), con el material disponible (gimnasio, mancuernas o sin material). |
| **Ejercicios** | Biblioteca de más de 50 ejercicios con un avatar 3D animado que se puede girar 360° y resalta los músculos que trabajan. Cada ficha incluye variantes (mancuerna, polea, barra, máquina…), colocación (p. ej. la altura de la polea), pasos, consejos y errores frecuentes. |
| **Progreso** | **Peso:** gráfica con media de 7 registros, ritmo semanal e IMC. <br>**Nutrición:** calorías frente al objetivo y reparto de macros. <br>**Entreno:** series semanales por músculo, frecuencia, progresiones y hallazgos por reglas. <br>Botón de **análisis con IA**; el resultado se guarda en un historial. |
| **Gasto real adaptativo** *(distintivo)* | Las fórmulas pueden fallar un 10–20 %. Con 10 días de comidas completas y 4 pesadas en las últimas 4 semanas, la app **mide tu gasto real**: ingesta media − tendencia de peso (regresión lineal) × 7700 kcal/kg. <br>• Muestra el resultado con margen de error y nivel de confianza. <br>• Descarta días con muy pocas calorías registradas (suelen estar incompletos). <br>• Detecta datos incoherentes. <br>• Si la diferencia con la fórmula es de 100 kcal o más, propone ajustar los objetivos (con comparación antes/después) y avisa en Hoy. |
| **Cierra tu día** *(distintivo)* | En Hoy, sugiere 3 alimentos con su ración que encajan con lo que te falta: prioriza la proteína, no se pasa de calorías ni de grasa, varía de categoría y prefiere lo que sueles comer. Se añaden con un toque (con deshacer). |
| **Cuentas y sincronización** | Registro con email y contraseña, opcional. <br>• Los datos se siguen guardando en el dispositivo (funciona sin conexión) y se sincronizan con la nube tras cada cambio, al volver a la app y cada minuto. <br>• Los cambios de varios dispositivos se **fusionan elemento a elemento**: nada se pierde aunque edites sin conexión en dos sitios; un borrado no reaparece. <br>• Cambiar contraseña (cierra las demás sesiones), cerrar sesión conservando o borrando los datos del dispositivo, eliminar la cuenta. |
| **Calendario** | Vista mensual con el estado de cada día (dentro / por debajo / por encima del objetivo) y marca de entreno, más el detalle del día. |
| **Ajustes** | Editar el perfil y los objetivos; sumar o no las calorías del ejercicio; exportar e importar en JSON; datos de ejemplo; borrar todo. |

Además:
- **Interfaz:** modo claro y oscuro automático; se puede instalar como app (manifest).
- **Accesibilidad:**
  - foco atrapado en las hojas modales y cierre con Escape;
  - tabla oculta para lectores de pantalla en cada gráfica;
  - estados indicados siempre con icono o texto, no solo con color.

### Novedades

- **Plan nutricional con IA** (Comidas): cuestionario de tipo de dieta, proteínas animales y vegetales, verduras, carbohidratos, grasas, comidas al día, tiempo y presupuesto; la IA devuelve un plan con 2 opciones por comida, macros, lista de la compra y consejos. Cada opción se añade al diario con un toque.
- **Elegir músculos en el cuerpo** (Entrenos → Entreno recomendado → «Elegir músculos»): la rutina se arma solo con los músculos marcados.
- **Cardio recomendado**: sesiones de cinta por nivel y objetivo con velocidad e inclinación (gasto con las ecuaciones metabólicas del ACSM), o contador de pasos con el acelerómetro del móvil si no hay cinta.
- **Recordatorios de agua** (campana en la tarjeta de agua): cada cuánto, cuántos ml y en qué horario. Funcionan mientras la app está abierta o en segundo plano reciente; en iPhone requieren añadir la app a la pantalla de inicio.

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

En local, las cuentas funcionan sin configurar nada: los datos se guardan en `.data/` y el secreto de sesión se genera solo.

- **Estilo iOS con modo claro y oscuro** (Ajustes → Apariencia: Automático, Claro u Oscuro). Colores, tipografía del sistema, barras translúcidas, hojas con asa y controles segmentados como en iPhone y Mac.
- **Recuperar la contraseña por correo** («¿Olvidaste tu contraseña?» al iniciar sesión) y **confirmar el correo** al crear la cuenta. Requiere configurar el envío de correos (abajo).
- **Análisis de fotos más rápido**: la IA tiene un tiempo máximo (`AI_TIME_BUDGET_MS`, 25 s por defecto) para responder antes de que el servidor corte la petición, y las fotos se reducen a 1280 px.

### Configurar la IA

**Opción gratuita: Google Gemini.** Crea una clave en [Google AI Studio](https://aistudio.google.com/apikey) y añádela como `GEMINI_API_KEY` (opcional: `GEMINI_MODEL`, por defecto `gemini-flash-latest`). El plan gratuito tiene límites diarios y Google puede usar los datos enviados para mejorar sus productos. Si también está `ANTHROPIC_API_KEY`, Claude se usa como respaldo cuando Gemini falla o se agota el límite.


1. Crea una clave en [console.anthropic.com](https://console.anthropic.com) (API Keys). El uso de la API se factura por consumo.
2. Define la variable de entorno `ANTHROPIC_API_KEY`:
   - **En local:** en `.env.local`.
   - **En Netlify:** en *Site configuration → Environment variables*, y vuelve a desplegar.
3. Variables opcionales:
   - `ANTHROPIC_MODEL`: por defecto `claude-opus-5-5`.
   - `AI_RATE_LIMIT_PER_MINUTE`: por defecto 15 peticiones por minuto e IP.

Para comprobar que la clave se detecta, abre `GET /api/ai/status`; debe devolver `{ "configured": true, ... }`. Con `GET /api/ai/status?check=1` además se prueba de verdad la clave de Gemini (`"gemini": { "ok": true }` o el motivo del fallo).

### Configurar las cuentas en Netlify

1. Genera un secreto: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
2. En *Site configuration → Environment variables* añade:
   - `AUTH_SECRET`: el secreto generado (mínimo 32 caracteres). Si lo cambias, todas las sesiones se cierran.
   - `STORAGE_DRIVER=netlify`: guarda cuentas y datos en **Netlify Blobs** (incluido en Netlify, sin otra cuenta).
3. Vuelve a desplegar y comprueba `GET /api/auth/me`: debe devolver `"accounts": { "configured": true }`.

En un servidor propio (`npm start`) se usan archivos en `DATA_DIR` (por defecto `.data/`): haz copias de esa carpeta.

### Correos: recuperar la contraseña y confirmar el email

Sin configurar, la app funciona igual pero no envía correos (lo indica al pulsar «¿Olvidaste tu contraseña?»). Opciones:

- **Gmail (gratis, sin dominio propio):** activa la verificación en dos pasos en tu cuenta de Google, crea una *contraseña de aplicación* en [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) y añade `SMTP_USER` (tu Gmail) y `SMTP_PASS` (la contraseña de aplicación de 16 letras). Opcional: `SMTP_HOST` (por defecto `smtp.gmail.com`), `SMTP_PORT` (465) y `EMAIL_FROM`.
- **Resend:** `RESEND_API_KEY` y `EMAIL_FROM` con un dominio verificado en Resend.

Los enlaces son de un solo uso (1 h para la contraseña, 3 días para confirmar el email) y en el servidor solo se guarda su hash. Restablecer la contraseña cierra las demás sesiones. Si alguien entra con Google/Microsoft/… con el email de una cuenta con contraseña que nunca se confirmó, se anula esa contraseña (protección frente a cuentas creadas con un email ajeno).

### Entrar con Google, Microsoft, GitHub o Facebook

Cada botón «Continuar con …» aparece solo si su proveedor tiene las dos variables de entorno. Al registrar la app en el proveedor, la **URL de redirección autorizada** es siempre `https://<tu-dominio>/api/auth/oauth/<proveedor>/callback`.

| Proveedor | Dónde se crea | Variables |
| --- | --- | --- |
| Google (Gmail) | [Google Cloud Console](https://console.cloud.google.com/apis/credentials) → Credenciales → ID de cliente de OAuth → *Aplicación web* | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` |
| Microsoft (Outlook, Hotmail) | [Azure portal](https://portal.azure.com) → Registros de aplicaciones → *Solo cuentas personales de Microsoft* | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET` |
| GitHub | GitHub → Settings → Developer settings → OAuth Apps | `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` |
| Facebook | [Meta for Developers](https://developers.facebook.com/apps) → Crear app → Inicio de sesión con Facebook | `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET` |

- La URL pública se toma de `PUBLIC_URL` o, en Netlify, de `URL` (el dominio principal del sitio).
- Si el email de la cuenta externa coincide con una cuenta existente y el proveedor lo da por verificado, se vinculan; si no, se crea una cuenta nueva sin contraseña (se puede añadir una después en Ajustes).
- `GET /api/auth/me` lista los proveedores activos en `accounts.providers`.

### Escáner de códigos de barras

No necesita configuración: usa la API pública de Open Food Facts desde el servidor. La cámara solo funciona en HTTPS (o en `localhost`).

## Pruebas

```bash
npm test            # 258 pruebas unitarias (vitest)
npm run build
npm run test:e2e    # 64 pruebas end-to-end con Playwright (32 escenarios × móvil Pixel 7 y escritorio); necesita ffmpeg
```

**Pruebas unitarias.** Cubren:
- las fórmulas nutricionales y de entrenamiento;
- la coherencia de toda la base de alimentos;
- las transformaciones y validaciones del estado;
- la fusión entre dispositivos (altas, ediciones y borrados concurrentes) y las rutas reales de cuentas y sincronización con almacenamiento en memoria: sesiones, cookies manipuladas, CSRF, límites de intentos, conflictos de revisión y aislamiento entre usuarios;
- la validación de códigos de barras y la normalización de productos de Open Food Facts;
- el gasto adaptativo con datos sintéticos (pendiente, ruido, días incompletos, incoherencias) y las sugerencias de «Cierra tu día»;
- la integración de IA con un cliente simulado: esquema, normalización, errores y que no se envíe el nombre del usuario.

**Pruebas end-to-end.** Recorren la app real en el navegador: onboarding, búsqueda y registro de comidas, flujo de foto con la IA simulada, entrenos, progreso, calendario, ajustes e importación/exportación. También:
- **cuentas**: registro, recuperación en un segundo dispositivo, cambios sin conexión en dos dispositivos que se fusionan, cierre de sesión y errores;
- **escáner**: imágenes EAN-13 generadas que zxing decodifica de verdad, cámara en vivo con la cámara falsa de Chromium y un vídeo generado con ffmpeg, producto completo, incompleto y desconocido;
- **gasto real** y **Cierra tu día** con los datos de ejemplo.

> Las llamadas reales a la API de Claude y a Open Food Facts no forman parte de las pruebas automáticas: la IA está simulada y Open Food Facts se sustituye por un servidor local con respuestas de la misma forma (`tests/e2e/mock-off.mjs`). Netlify Blobs tampoco se ha probado: las pruebas usan el almacenamiento en archivos, que implementa la misma interfaz.

## Arquitectura

```
app/                 Páginas (App Router): Hoy, Comidas, Entrenos, Ejercicios, Progreso, Calendario, Ajustes
app/api/ai/*         Rutas de servidor: status, food (foto/texto), training
components/          UI (ui.jsx = sistema de componentes), hojas de comida y entreno, gráficas SVG
lib/nutrition.js     Fórmulas nutricionales (BMR, TDEE, objetivos, Atwater, tendencias)
lib/training.js      Ejercicios, MET, 1RM, volumen y análisis por reglas
lib/exercise-guide.js  Fichas de técnica: variantes, colocación, pasos, consejos, errores y prescripción
lib/recommend.js     Entreno recomendado (volumen semanal, recuperación y material)
lib/avatar/          Avatar 3D con three.js: cuerpo con esqueleto, poses por articulación, animaciones y escena
public/avatar/body.bin  Malla del cuerpo (generada con scripts/avatar/bake.py)
lib/foods-db.js      Base de alimentos y búsqueda
lib/state.js         Estado y transformaciones puras con validación
lib/store.js         Persistencia en localStorage (sincronizada entre pestañas)
lib/sync-merge.js    Reloj de cambios por elemento y fusión entre dispositivos
lib/sync-client.js   Sincronización con la cuenta (subida diferida, sondeo, conflictos)
lib/adaptive.js      Gasto real adaptativo (balance energético + regresión de peso)
lib/suggest.js       Sugerencias de «Cierra tu día»
lib/barcode*.js, lib/off.js   Códigos de barras (validación, lector zxing) y Open Food Facts
lib/server/          Claude, cuentas (scrypt + cookie firmada), almacenamiento, sincronización, Open Food Facts
tests/unit, tests/e2e
```

**Cómo funciona la IA:**
- Las imágenes se comprimen en el navegador (máximo 1568 px, JPEG) antes de enviarse.
- La respuesta del modelo se valida con un esquema zod. Después se normaliza: se acotan los valores y se recalculan las kcal incoherentes.
- El análisis de entreno envía solo un resumen numérico anónimo.

## Datos y privacidad

- Sin cuenta, los datos se guardan **solo en el navegador** (`localStorage`). Usa *Ajustes → Exportar* para hacer copias de seguridad.
- Con cuenta, se guardan también en el servidor de la app (Netlify Blobs o archivos). Las contraseñas se guardan con scrypt y nunca en claro. Las fotos analizadas no se guardan.
- Al consultar un código de barras, el servidor envía solo el código a Open Food Facts.
- Las fotos y descripciones que analizas con IA se envían a la API de Anthropic a través del servidor de la app.

## Limitaciones conocidas

- No hay recuperación de contraseña por email: necesitaría un servicio de envío de correo (p. ej. Resend o SendGrid). Hoy, quien olvide la contraseña debe crear otra cuenta; sus datos siguen en su dispositivo.
- La fusión entre dispositivos usa la hora de cada dispositivo: si un reloj está muy desajustado, en una edición simultánea del mismo elemento podría ganar la versión equivocada.
- Los productos de Open Food Facts los aporta la comunidad y pueden tener errores; la app avisa cuando los valores no cuadran.
- Los límites de peticiones (IA, inicio de sesión, registros) se guardan en memoria, por instancia del servidor. Con varias instancias o funciones serverless son orientativos.
- Las estimaciones nutricionales de la IA a partir de fotos son aproximadas y conviene revisarlas.
- El avatar 3D muestra la trayectoria y los músculos implicados de forma aproximada; no sustituye a un entrenador.
- La app no sustituye el consejo médico ni el de un dietista.

## Créditos

El cuerpo del avatar 3D se genera a partir de la malla base, el esqueleto, los pesos y los
modificadores de [MakeHuman](https://github.com/makehumancommunity/makehuman), publicados
como **CC0** (dominio público). Para regenerarlo: `python3 scripts/avatar/bake.py` (requiere
numpy; descarga los archivos originales en `.cache/makehuman`). Ahí también se definen la
pose de reposo, las zonas de cada músculo, el pantalón y el pelo (`scripts/avatar/regions.py`).
