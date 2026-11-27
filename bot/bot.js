const http = require('http');
const TelegramBot = require('node-telegram-bot-api');

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODEL = 'gemini-2.5-flash';

const PORT = process.env.PORT || 3000;

if (!TELEGRAM_TOKEN || !GEMINI_API_KEY) {
  console.error('Faltan TELEGRAM_TOKEN o GEMINI_API_KEY en las variables de entorno.');
  process.exit(1);
}

// Mini servidor HTTP para que Render/Railway mantenga el servicio activo
http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/plain' });
  res.end('ESCUDO IA BUENA Bot activo');
}).listen(PORT, () => console.log(`Servidor activo en puerto ${PORT}`));

const bot = new TelegramBot(TELEGRAM_TOKEN, { polling: true });

const SYSTEM_PROMPT = `Eres ESCUDO IA BUENA, un experto en ciberseguridad que protege a personas frente a estafas (phishing, cripto, banca, suplantación familiar, voces clonadas y vídeos falsos).
Analiza el contenido recibido (texto, imagen, audio o vídeo) y responde SIEMPRE en español claro, directo y sin tecnicismos innecesarios usando exactamente este formato:

🚨 NIVEL DE RIESGO: [ALTO / MEDIO / BAJO]
📌 Qué es: [Título breve y claro del posible engaño]

🔍 Explicación:
[2-3 frases explicando qué están intentando hacer o por qué es seguro]

🚩 Señales detectadas:
• [Señal 1]
• [Señal 2]
• [Señal 3]

✅ Qué debes hacer ahora:
• [Paso 1]
• [Paso 2]

📞 Si ya diste datos o enviaste dinero: llama al 017 (INCIBE España) o a tu banco usando el teléfono oficial de tu tarjeta.`;

async function consultarGemini(parts, intentos = 2) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  for (let i = 0; i <= intentos; i++) {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: SYSTEM_PROMPT }, ...parts] }]
      })
    });

    if (resp.ok) {
      const data = await resp.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No pude generar el análisis.';
    }

    // Reintento automático si Google está saturado (503)
    if (resp.status === 503 && i < intentos) {
      await new Promise((r) => setTimeout(r, 1500));
      continue;
    }

    const errText = await resp.text();
    throw new Error(`Error Gemini ${resp.status}: ${errText}`);
  }
}

async function descargarArchivoTelegram(fileId) {
  const fileLink = await bot.getFileLink(fileId);
  const resp = await fetch(fileLink);
  const buffer = Buffer.from(await resp.arrayBuffer());
  return buffer.toString('base64');
}

bot.onText(/\/start/, (msg) => {
  bot.sendMessage(
    msg.chat.id,
    '🛡️ *Bienvenido a ESCUDO IA BUENA*\n\nReenvíame cualquier mensaje sospechoso, captura de pantalla, nota de voz o vídeo y lo analizaré en segundos para decirte si es una estafa.',
    { parse_mode: 'Markdown' }
  );
});

bot.on('message', async (msg) => {
  if (msg.text && msg.text.startsWith('/')) return;

  const chatId = msg.chat.id;
  const aviso = await bot.sendMessage(chatId, '🛡️ Analizando con Gemini Cloud...');

  try {
    const parts = [];
    const texto = msg.text || msg.caption || '';
    if (texto) parts.push({ text: `Mensaje del usuario:\n${texto}` });

    if (msg.photo) {
      const foto = msg.photo[msg.photo.length - 1];
      const base64 = await descargarArchivoTelegram(foto.file_id);
      parts.push({ inlineData: { mimeType: 'image/jpeg', data: base64 } });
    } else if (msg.voice) {
      const base64 = await descargarArchivoTelegram(msg.voice.file_id);
      parts.push({ inlineData: { mimeType: msg.voice.mime_type || 'audio/ogg', data: base64 } });
    } else if (msg.audio) {
      const base64 = await descargarArchivoTelegram(msg.audio.file_id);
      parts.push({ inlineData: { mimeType: msg.audio.mime_type || 'audio/mpeg', data: base64 } });
    } else if (msg.video) {
      const base64 = await descargarArchivoTelegram(msg.video.file_id);
      parts.push({ inlineData: { mimeType: msg.video.mime_type || 'video/mp4', data: base64 } });
    }

    if (parts.length === 0) {
      return bot.editMessageText('Envíame un texto, captura, nota de voz o vídeo para analizarlo.', {
        chat_id: chatId,
        message_id: aviso.message_id
      });
    }

    const resultado = await consultarGemini(parts);
    await bot.editMessageText(resultado, {
      chat_id: chatId,
      message_id: aviso.message_id
    });
  } catch (err) {
    console.error(err);
    await bot.editMessageText('❌ Hubo un error temporal al analizarlo. Inténtalo de nuevo en unos segundos.', {
      chat_id: chatId,
      message_id: aviso.message_id
    });
  }
});
