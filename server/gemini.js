// Asks Google Gemini on its free tier. Each model has its own small free quota, so when one is used up the next one answers.
const API = Deno.env.get('GEMINI_URL') || 'https://generativelanguage.googleapis.com/v1beta/models/';
const MODELS = (Deno.env.get('GEMINI_MODELS') || 'gemini-3.8-flash,gemini-4-hydrogen,gemini-3.6-flash,gemini-3.5-flash-lite').split(',').map((m) => m.trim());
const HARD = ['outline', 'region', 'fresh'];                 // these get the stronger models first, the others the quick one
const TOTAL = 135000;                                         // the free server stops a request after 150 seconds
const rest = new Map();                                       // model -> do not ask again before this moment
export class Problem extends Error { constructor(code, wait) { super(code); this.code = code; this.wait = wait; } }

function read(t) {
  try { return JSON.parse(t); } catch { /* maybe wrapped in other text */ }
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  try { return a < 0 ? undefined : JSON.parse(t.slice(a, b + 1)); } catch { return undefined; }
}
// Milliseconds until midnight in California, when the daily quota starts again.
const untilReset = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return (24 * 60 - h * 60 - m + 1) * 60000; };

export async function ask(task, prompt) {
  const key = Deno.env.get('GEMINI_API_KEY'), end = Date.now() + TOTAL;
  if (!key) throw new Problem('no_key');
  let last = 'slow', refusals = 0;
  for (const model of HARD.includes(task) ? MODELS : [...MODELS].reverse()) {
    if ((rest.get(model) || 0) > Date.now()) { if (last === 'slow') last = 'rate_limited'; continue; }
    const left = end - Date.now(); if (left < 15000) break;
    let r, d;
    try {
      r = await fetch(`${API}${model}:generateContent`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal: AbortSignal.timeout(Math.min(left, 90000)),
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32000, thinkingConfig: { thinkingLevel: 'LOW' } } }),
      });
      d = await r.json();
    } catch (e) { console.warn(model, task, e.name); continue; }
    if (r.ok) {
      const c = d.candidates?.[0], stop = c?.finishReason;
      if (d.promptFeedback?.blockReason || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'].includes(stop)) { if (++refusals > 1) throw new Problem('refused'); last = 'refused'; continue; }
      const answer = read((c?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join(''));
      console.log(model, task, stop, d.usageMetadata?.promptTokenCount, d.usageMetadata?.candidatesTokenCount);
      if (stop === 'STOP' && answer !== undefined) return answer;
      last = 'invalid_json'; continue;
    }
    const why = JSON.stringify(d.error || {}); console.warn(model, task, r.status, why.slice(0, 400));
    if (r.status === 401 || r.status === 403 || /API_KEY_INVALID|API key not valid|API key expired/.test(why)) throw new Problem('no_key');
    if (r.status === 429) {
      const s = Number(/"retryDelay":"([\d.]+)s"/.exec(why)?.[1]) || 30;
      rest.set(model, Date.now() + (/PerDay/i.test(why) ? untilReset() : Math.min(s, 120) * 1000)); last = 'rate_limited';
    } else if (r.status >= 500) { rest.set(model, Date.now() + 15000); last = 'rate_limited'; } else { rest.set(model, Date.now() + 600000); last = 'slow'; }   // for example a model that Google has retired
  }
  if (last === 'rate_limited') {
    const soon = Math.min(...MODELS.map((m) => rest.get(m) || 0)) - Date.now();
    if (soon > 180000) throw new Problem('daily_limit');
    throw new Problem('rate_limited', Math.max(3, Math.ceil(soon / 1000)));
  }
  throw new Problem(last);
}
