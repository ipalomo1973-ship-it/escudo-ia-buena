# 🛡️ ESCUDO IA BUENA — Guía de Lanzamiento (App Instalable PWA + Motor IA Seguro)

Esta carpeta contiene tu aplicación completa lista para publicarse gratis en internet y que cualquier persona pueda instalarla en su móvil Android o iPhone.

## Qué incluye este paquete
- `index.html`: La aplicación completa (Modo Fácil, voz en español, Cripto, Banca, Texto, Capturas, Audio/Voz y Vídeo).
- `manifest.json` y `sw.js`: Convierten la web en una **App Instalable (PWA)** con botón de instalación.
- `icon.svg`: El emblema oficial del Escudo IA BUENA para la pantalla del móvil.
- `api/analizar.js` y `vercel.json`: El motor seguro en la nube listo para conectarse a Gemini sin exponer tu clave.

---

## Opción 1: Lanzamiento en 2 minutos (0 € · Sin cuentas técnicas)
Ideal para probarla hoy mismo con tu familia y amigos usando el motor de análisis local:
1. Entra desde un ordenador en **https://app.netlify.com/drop**
2. Descomprime este archivo `.zip` y arrastra la carpeta `escudo_pwa` dentro de la página.
3. En 10 segundos Netlify te dará un enlace público (`https://...netlify.app`).
4. Comparte ese enlace por WhatsApp: al abrirlo en el móvil, saldrá el botón **«Instalar»** para añadir el Escudo IA BUENA a la pantalla principal.

---

## Opción 2: Lanzamiento Completo con IA Multimodal en la Nube (0 € capa gratuita)
Para que el análisis profundo de **capturas, voces clonadas y vídeos** funcione para miles de personas con total seguridad:
1. Consigue una clave gratuita de API en **Google AI Studio** (`aistudio.google.com`).
2. Crea una cuenta gratuita en **Vercel** (`vercel.com`) y sube esta carpeta (vía GitHub o Vercel CLI).
3. En el panel de tu proyecto en Vercel, ve a **Settings → Environment Variables** y añade:
   - Nombre: `GEMINI_API_KEY`
   - Valor: *(pega tu clave de Google AI Studio)*
4. Pulsa **Redeploy**. A partir de ese momento, tu app usará automáticamente `/api/analizar` con total seguridad y mantendrá el motor local como respaldo si alguna vez se cae la conexión.

---

## Paso futuro: Publicar en Google Play Store
Cuando ya tengas tu enlace funcionando en Vercel o Netlify, entra en **https://www.pwabuilder.com**, pega tu enlace y te generará el archivo `.aab` listo para subir a Google Play (único pago de 25 $ por cuenta de desarrollador).