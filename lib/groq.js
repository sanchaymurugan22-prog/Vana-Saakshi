// Optional Groq integration. Everything here returns null when there is no key
// or when the API fails, so the app keeps working with the rule-based fallback.

const BASE = 'https://api.groq.com/openai/v1';
const STT_MODEL = () => process.env.GROQ_STT_MODEL || 'whisper-large-v3-turbo';
const LLM_MODEL = () => process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';

function enabled() {
  return Boolean(process.env.GROQ_API_KEY && process.env.GROQ_API_KEY.trim());
}

async function transcribe(audioBuffer, mimeType, language) {
  if (!enabled()) return null;
  try {
    const form = new FormData();
    const ext = (mimeType || '').includes('ogg') ? 'ogg' : (mimeType || '').includes('mp4') ? 'mp4' : 'webm';
    form.append('file', new Blob([audioBuffer], { type: mimeType || 'audio/webm' }), 'speech.' + ext);
    form.append('model', STT_MODEL());
    if (language && language !== 'auto') form.append('language', language);
    form.append('response_format', 'json');
    const res = await fetch(BASE + '/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.GROQ_API_KEY },
      body: form,
      signal: AbortSignal.timeout(20000)
    });
    if (!res.ok) { console.warn('[groq] transcription failed', res.status); return null; }
    const data = await res.json();
    return (data.text || '').trim();
  } catch (e) {
    console.warn('[groq] transcription error', e.message);
    return null;
  }
}

async function chatJSON(system, user) {
  if (!enabled()) return null;
  try {
    const res = await fetch(BASE + '/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.GROQ_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: LLM_MODEL(),
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }]
      }),
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) { console.warn('[groq] chat failed', res.status); return null; }
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  } catch (e) {
    console.warn('[groq] chat error', e.message);
    return null;
  }
}

// Understands a caller's answer in any Indian language and returns a clean English value.
// kind: intent | yesno | name | number | text | crops
async function understand(kind, question, answer) {
  const system = `You help a toll-free voice line for tribal forest families in India.
The caller may speak English, Tamil, Hindi or another Indian language, often informally.
Return ONLY JSON: {"value": ..., "confident": true|false}.
Rules by kind:
- intent: value is one of "claim","status","witness","emergency","complaint","scheme","price","health" or null. Medical danger (snakebite, bleeding, accident, wild animal attack) is always "emergency".
- yesno: value is "yes", "no" or null.
- name: value is the person's or place's name in English letters, or null.
- number: value is an integer (e.g. "about forty years" -> 40, "more than 35" -> 35) or null.
- crops: value is an array of crop names in English (e.g. ["Ragi","Little millet"]).
- text: value is a short English rendering of the answer (max 12 words).`;
  const out = await chatJSON(system, `kind: ${kind}\nquestion asked: ${question}\ncaller said: ${answer}`);
  if (!out || out.value === undefined) return null;
  return out;
}

async function translate(text, lang) {
  if (!enabled() || !lang || lang === 'en') return null;
  const names = { hi: 'Hindi', ta: 'Tamil', te: 'Telugu', kn: 'Kannada', ml: 'Malayalam', mr: 'Marathi', bn: 'Bengali', or: 'Odia', gu: 'Gujarati' };
  if (!names[lang]) return null;
  const out = await chatJSON(
    `Translate the message for a phone call into simple spoken ${names[lang]} that a rural speaker understands. Keep claim numbers like VS-2041 and digits as they are. Return JSON {"text": "..."}.`,
    text
  );
  return out && out.text ? out.text : null;
}

module.exports = { enabled, transcribe, understand, translate };
