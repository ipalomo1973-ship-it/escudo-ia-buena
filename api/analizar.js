export const maxDuration = 30;

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método no permitido' });

  let texto = '';
  let idioma = 'es';

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    texto = (body.texto || body.text || body.mensaje || body.contenido || '').toString().trim();
    const categoria = (body.categoria || body.category || 'General').toString();
    const tipo = (body.tipo || body.type || 'texto').toString();
    const langRaw = (body.idioma || body.lang || 'es').toString().toLowerCase().slice(0, 2);
    idioma = ['es', 'en', 'fr'].includes(langRaw) ? langRaw : 'es';

    const archivoBase64 = body.archivo || body.file || body.media || body.imagen || body.image || null;
    const mimeType = body.mimeType || body.mime || 'image/jpeg';

    if (!texto && !archivoBase64) {
      const mensajesVacios = {
        es: 'Pega un mensaje o sube una captura, audio o vídeo para analizarlo.',
        en: 'Paste a message or upload a screenshot, audio, or video to analyze.',
        fr: 'Collez un message ou importez une capture, un audio ou une vidéo à analyser.'
      };
      return res.status(400).json({ error: mensajesVacios[idioma] });
    }

    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(200).json(analisisLocalRespaldo(texto, idioma, 'Falta GEMINI_API_KEY en Vercel'));
    }

    const nombreIdioma = {
      es: 'ESPAÑOL (claro, cercano y sin tecnicismos)',
      en: 'ENGLISH (clear, empathetic, and jargon-free)',
      fr: 'FRANÇAIS (clair, bienveillant et sans jargon technique)'
    }[idioma];

    const promptSistema = `Eres ESCUDO IA BUENA, un experto forense en ciberseguridad y prevención de estafas diseñado para proteger a cualquier persona (jóvenes y mayores).
Debes responder SIEMPRE en ${nombreIdioma}.

Analiza el contenido proporcionado (categoría: "${categoria}", tipo: "${tipo}").
Detecta específicamente señales de:
- Suplantación de bancos, cuentas bloqueadas, códigos SMS/OTP o enlaces acortados/falsos.
- Estafas de "hijo/familiar en apuros" por WhatsApp pidiendo dinero urgente.
- Estafas de paquetería (Correos, DHL, aduanas), multas (DGT, Hacienda) o premios falsos.
- Estafas de Bizum inverso, Wallapop/Vinted o falsas ofertas de trabajo.
- Fraudes cripto/Web3 (ganancias garantizadas, recuperación de fondos, frases semilla).
- Voces clonadas o vídeos manipulados (deepfakes) con urgencia emocional.

Devuelve ÚNICAMENTE un objeto JSON válido (sin texto fuera del JSON ni bloques markdown) con esta estructura exacta:
{
  "riesgo": "ALTO" | "MEDIO" | "BAJO",
  "puntuacion": 0-100,
  "titulo": "Resumen corto y directo del veredicto",
  "explicacion": "Explicación humana en 2-3 frases de qué están intentando hacer y por qué es sospechoso o seguro",
  "senales": ["Señal detectada 1", "Señal detectada 2", "Señal detectada 3"],
  "consejos": ["Paso inmediato 1", "Paso inmediato 2", "Paso inmediato 3"],
  "emergencia": "Qué hacer si la persona ya ha pulsado el enlace, dado datos o enviado dinero",
  "motor": "Gemini Cloud"
}`;

    const parts = [{ text: promptSistema }];
    if (texto) parts.push({ text: `Contenido a analizar:\n"""${texto}"""` });

    if (archivoBase64) {
      const base64Limpio = archivoBase64.includes(',') ? archivoBase64.split(',')[1] : archivoBase64;
      parts.push({ inline_data: { mime_type: mimeType, data: base64Limpio } });
    }

    // 1. Probamos primero el modelo principal
    let modelosAProbar = ['gemini-3.8-flash'];
    let ultimoError = 'Sin respuesta de Gemini';

    // Función auxiliar para llamar a un modelo concreto
    const llamarModelo = async (modelo, msTimeout) => {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent?key=${apiKey}`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), msTimeout);

      try {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: {
              temperature: 0.2,
              responseMimeType: 'application/json'
            }
          })
        });
        clearTimeout(timeoutId);

        if (resp.ok) {
          const data = await resp.json();
          const textoResp = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
          const jsonLimpio = textoResp.replace(/```json|```/gi, '').trim();
          const resultado = JSON.parse(jsonLimpio);
          resultado.motor = 'Gemini Cloud';
          resultado.idioma = idioma;
          return { ok: true, resultado };
        }

        const errData = await resp.json().catch(() => ({}));
        const msg = errData?.error?.message || `HTTP ${resp.status}`;
        return { ok: false, status: resp.status, error: `${modelo} (${resp.status}): ${msg.slice(0, 60)}` };
      } catch (e) {
        clearTimeout(timeoutId);
        return { ok: false, status: 0, error: `${modelo}: ${e.name === 'AbortError' ? 'Timeout' : e.message}` };
      }
    };

    // Intento 1: gemini-3.8-flash
    const primerIntento = await llamarModelo(modelosAProbar[0], 10000);
    if (primerIntento.ok) return res.status(200).json(primerIntento.resultado);
    ultimoError = primerIntento.error;

    // 2. Si falla (y no es error de clave inválida), pedimos a Google la lista real de modelos activos
    if (![400, 401, 403].includes(primerIntento.status)) {
      try {
        const listResp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
        if (listResp.ok) {
          const listData = await listResp.json();
          const activos = (listData.models || [])
            .filter((m) =>
              (m.supportedGenerationMethods || []).includes('generateContent') &&
              m.name.includes('flash') &&
              !m.name.includes('gemini-3.8-flash') &&
              !m.name.includes('image') &&
              !m.name.includes('audio') &&
              !m.name.includes('tts')
            )
            .map((m) => m.name.replace('models/', ''))
            .reverse()
            .slice(0, 3);

          for (const modeloAlt of activos) {
            const intento = await llamarModelo(modeloAlt, 8000);
            if (intento.ok) return res.status(200).json(intento.resultado);
            ultimoError = intento.error;
          }
        }
      } catch (e) {
        ultimoError = `Error listando modelos: ${e.message}`;
      }
    }

    return res.status(200).json(analisisLocalRespaldo(texto, idioma, ultimoError));
  } catch (error) {
    return res.status(200).json(analisisLocalRespaldo(texto, idioma, `Error interno: ${error.message}`));
  }
}

function analisisLocalRespaldo(texto, idioma, motivo) {
  const t = (texto || '').toLowerCase();
  const patrones = [
    'bloquead', 'urgente', 'enlace', 'verifica', 'contraseña', 'clave', 'banco',
    'bizum', 'cripto', 'wallet', 'semilla', 'premio', 'aduana', 'paquete',
    'blocked', 'urgent', 'verify', 'password', 'bank', 'crypto', 'seed', 'click',
    'bloqué', 'vérifier', 'mot de passe', 'banque', 'colis', 'lien'
  ];

  const coincidencias = patrones.filter((p) => t.includes(p));
  const esAlto = coincidencias.length >= 2;
  const esMedio = coincidencias.length === 1;
  const riesgo = esAlto ? 'ALTO' : esMedio ? 'MEDIO' : 'BAJO';
  const puntuacion = esAlto ? 88 : esMedio ? 55 : 15;

  const textos = {
    es: {
      ALTO: {
        titulo: 'Posible estafa detectada',
        explicacion: 'El mensaje usa urgencia o pide acciones delicadas típicas de un engaño. No pulses enlaces ni envíes dinero.',
        consejos: ['No pulses ningún enlace ni descargues archivos.', 'Verifica llamando tú mismo al número oficial.', 'Bloquea y borra el contacto si no lo conoces.'],
        emergencia: 'Si ya diste datos o dinero: llama a tu banco para bloquear tarjetas, cambia contraseñas y llama al 017 (INCIBE).'
      },
      MEDIO: {
        titulo: 'Precaución: revisa antes de actuar',
        explicacion: 'Hay señales que requieren confirmación por otro canal antes de fiarte.',
        consejos: ['Confirma por una llamada directa fuera de este chat.', 'No compartas códigos que recibas por SMS.'],
        emergencia: 'Ante la duda, no respondas y consulta con alguien de confianza.'
      },
      BAJO: {
        titulo: 'Sin señales claras de estafa',
        explicacion: 'No se detectan patrones obvios de engaño, pero mantén siempre la precaución si te piden dinero o datos.',
        consejos: ['Nunca compartas contraseñas ni códigos bancarios.'],
        emergencia: 'Si notas algo extraño después, corta la conversación.'
      }
    },
    en: {
      ALTO: {
        titulo: 'Likely scam detected',
        explicacion: 'This message uses urgency or sensitive requests typical of phishing. Do not click links or send money.',
        consejos: ['Do not click any links or download files.', 'Verify by calling the official number yourself.', 'Block and report the sender.'],
        emergencia: 'If you already shared data or money: contact your bank immediately to freeze cards and change your passwords.'
      },
      MEDIO: {
        titulo: 'Caution: verify before acting',
        explicacion: 'Some elements look suspicious and should be confirmed through an independent channel.',
        consejos: ['Confirm via a direct phone call outside this chat.', 'Never share SMS verification codes.'],
        emergencia: 'When in doubt, do not reply and ask someone you trust.'
      },
      BAJO: {
        titulo: 'No clear scam signs found',
        explicacion: 'No obvious scam patterns were detected, though you should always stay alert if asked for money or data.',
        consejos: ['Never share passwords or banking codes.'],
        emergencia: 'If anything feels off later, stop replying immediately.'
      }
    },
    fr: {
      ALTO: {
        titulo: 'Arnaque probable détectée',
        explicacion: 'Ce message utilise l’urgence ou demande des informations sensibles typiques d’une fraude. Ne cliquez sur aucun lien.',
        consejos: ['Ne cliquez sur aucun lien et ne téléchargez rien.', 'Vérifiez en appelant vous-même le numéro officiel.', 'Bloquez et signalez l’expéditeur.'],
        emergencia: 'Si vous avez déjà partagé des données ou payé : contactez immédiatement votre banque pour bloquer vos cartes et changez vos mots de passe.'
      },
      MEDIO: {
        titulo: 'Prudence : vérifiez avant d’agir',
        explicacion: 'Certains éléments méritent une vérification par un autre moyen avant de faire confiance.',
        consejos: ['Confirmez par un appel direct hors de cette conversation.', 'Ne partagez jamais de codes reçus par SMS.'],
        emergencia: 'En cas de doute, ne répondez pas et demandez conseil à un proche.'
      },
      BAJO: {
        titulo: 'Aucun signe évident d’arnaque',
        explicacion: 'Aucun schéma d’escroquerie évident n’a été détecté, mais restez vigilant si l’on vous demande de l’argent ou des données.',
        consejos: ['Ne partagez jamais vos mots de passe ni vos codes bancaires.'],
        emergencia: 'Si quelque chose vous semble étrange ensuite, coupez le contact.'
      }
    }
  };

  const bloque = textos[idioma][riesgo];
  return {
    riesgo,
    puntuacion,
    titulo: bloque.titulo,
    explicacion: bloque.explicacion,
    senales: coincidencias.length ? coincidencias : [motivo],
    consejos: bloque.consejos,
    emergencia: bloque.emergencia,
    motor: 'Respaldo local',
    idioma
  };
}
