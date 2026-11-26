export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return res.status(503).json({
      error: 'API_KEY_NOT_CONFIGURED',
      message: 'El motor en la nube aún no tiene clave configurada; usando respaldo local.'
    });
  }

  try {
    const { text = '', sector = 'Criptomonedas y Web3', mediaParts = [] } = req.body || {};

    const systemInstruction = `Eres ESCUDO IA BUENA, un sistema estrictamente defensivo diseñado para proteger a las personas frente a estafas, phishing, suplantación de identidad, fraudes bancarios, robos de criptomonedas, voces clonadas y videos deepfake.
Reglas inquebrantables:
1. Claridad extrema en español sencillo (comprensible en 3 segundos incluso para personas mayores).
2. Honestidad: nunca prometas certeza del 100%, explica señales concretas.
3. Responde ÚNICAMENTE en JSON válido con esta estructura exacta:
{
  "risk": "ALTO" | "MEDIO" | "BAJO",
  "headline": "Frase corta y contundente (máx 18 palabras)",
  "origin": "Análisis de Capa 1: remitente, enlaces, metadatos o señales visuales/sonoras",
  "intention": "Análisis de Capa 2: manipulación emocional, urgencia, codicia, miedo o petición de claves/dinero",
  "contrast": "Análisis de Capa 3: qué comprobación exacta debe hacer el humano fuera de este canal",
  "ruleCategory": "CRYPTO" | "BANK" | "DEEPFAKE" | "GENERAL"
}`;

    const parts = [
      {
        text: `Ámbito seleccionado: ${sector}
Contenido o contexto aportado por el usuario:
${text || '(Sin texto adicional; analiza el archivo adjunto)'}`
      }
    ];

    if (Array.isArray(mediaParts)) {
      for (const m of mediaParts.slice(0, 4)) {
        if (m && m.mimeType && m.data) {
          parts.push({
            inlineData: {
              mimeType: m.mimeType,
              data: m.data
            }
          });
        }
      }
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json'
        }
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: 'UPSTREAM_ERROR', detail: errText.slice(0, 200) });
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
    const parsed = JSON.parse(rawText);

    return res.status(200).json({
      source: 'IA BUENA · Motor Gemini Seguro',
      ...parsed
    });
  } catch (err) {
    return res.status(500).json({ error: 'SERVER_ERROR', message: err.message });
  }
}
```[span_0](start_span)[span_0](end_span)

1. Vuelve a GitHub y **pégalo** donde dice `Enter file contents here`.
2. Arriba, en `Name your file...`, escribe **`api/analizar.js`**.
3. Pulsa el botón verde **`Commit changes...`** y confirma pulsando **`Commit changes`** de nuevo[span_1](start_span)[span_1](end_span).

Cuando lo guardes, avísame y pasamos a **Vercel** para publicar la app.
