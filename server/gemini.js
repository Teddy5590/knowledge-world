// Asks Google Gemini on its free tier. Each model has its own small free quota, and any of them can be stuck for minutes.
// So nobody waits for one model: if it has not started to answer soon, the next one is asked too, and the first good answer wins.
const API = Deno.env.get('GEMINI_URL') || 'https://generativelanguage.googleapis.com/v1beta/models/';
const MODELS = (Deno.env.get('GEMINI_MODELS') || 'gemini-3.5-flash-lite,gemini-3.6-flash,gemini-4-hydrogen,gemini-3.8-flash').split(',').map((m) => m.trim());
// The light model comes first: on the free tier it needed 11 to 14 seconds for a course map or a set of lessons, the others 40 to 100.
// Questions have to be exactly right, so it thinks longer about those.
const CAREFUL = ['region', 'fresh'];
const START = Number(Deno.env.get('WAIT_START') || 8) * 1000;    // no first word after this long: ask the next model as well
const WRITE = Number(Deno.env.get('WAIT_WRITE') || 25) * 1000;    // started, but still not finished after this long: the same
// Supabase's free plan stops a server copy 150 seconds after it woke up, and one copy can
// serve several requests. So a request may last 70 seconds at most; the game then asks once more.
const TOTAL = Number(Deno.env.get('WAIT_TOTAL') || 70) * 1000;
const rest = new Map(), stuck = new Map();                    // model -> do not ask before this moment, or ask it last
export class Problem extends Error { constructor(code, wait) { super(code); this.code = code; this.wait = wait; } }

function read(t) {
  try { return JSON.parse(t); } catch { /* maybe wrapped in other text */ }
  const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  try { return a < 0 ? undefined : JSON.parse(t.slice(a, b + 1)); } catch { return undefined; }
}
// Milliseconds until midnight in California, when the daily quota starts again.
const untilReset = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return (24 * 60 - h * 60 - m + 1) * 60000; };

// One model. The answer arrives in small pieces, so started() can tell at once that it is really writing.
async function one(model, key, prompt, level, signal, started) {
  const r = await fetch(`${API}${model}:streamGenerateContent?alt=sse`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': key }, signal,
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json', maxOutputTokens: 32000, thinkingConfig: { thinkingLevel: level, includeThoughts: true } } }),
  });
  if (!r.ok) {
    const why = (await r.text()).slice(0, 4000);
    console.warn(model, r.status, why.replace(/\s+/g, ' ').slice(0, 400));
    if (r.status === 401 || r.status === 403 || /API_KEY_INVALID|API key not valid|API key expired/.test(why)) throw new Problem('no_key');
    if (r.status === 429) {
      const s = Number(/"retryDelay":\s*"([\d.]+)s"/.exec(why)?.[1]) || 30;
      rest.set(model, Date.now() + (/PerDay/i.test(why) ? untilReset() : Math.min(s, 120) * 1000)); throw new Problem('rate_limited');
    }
    if (r.status >= 500) { rest.set(model, Date.now() + 15000); throw new Problem('rate_limited'); }
    rest.set(model, Date.now() + 600000); throw new Problem('slow');   // for example a model that Google has retired
  }
  let text = '', stop = '', blocked = false, buffer = '';
  const piece = (line) => {
    if (!line.startsWith('data:')) return;
    const d = read(line.slice(5)), c = d?.candidates?.[0];
    if (d?.promptFeedback?.blockReason) blocked = true;
    for (const p of c?.content?.parts || []) { started(); if (!p.thought && p.text) text += p.text; }   // its thoughts only show that it is working
    if (c?.finishReason) stop = c.finishReason;
  };
  for await (const bytes of r.body.pipeThrough(new TextDecoderStream())) {
    buffer += bytes; const lines = buffer.split(/\r?\n/); buffer = lines.pop(); lines.forEach(piece);
  }
  piece(buffer);
  if (blocked || ['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION'].includes(stop)) throw new Problem('refused');
  const answer = read(text);
  if (stop !== 'STOP' || answer === undefined) { console.warn(model, 'unfinished', stop, text.length); throw new Problem('invalid_json'); }
  return answer;
}

export function ask(task, prompt, again) {
  const key = Deno.env.get('GEMINI_API_KEY'), t0 = Date.now();
  if (!key) return Promise.reject(new Problem('no_key'));
  const late = (m) => ((stuck.get(m) || 0) > t0 ? 1 : 0);
  const free = (again ? [...MODELS.slice(1), MODELS[0]] : MODELS).filter((m) => (rest.get(m) || 0) <= t0).sort((a, b) => late(a) - late(b));
  return new Promise((yes, no) => {
    const all = new AbortController(), silent = new Set(), codes = [];
    const tries = [], at = () => Math.round((Date.now() - t0) / 100) / 10;      // seconds, to see which model is slow
    let running = 0, timer = null, over = false;
    const end = (fn, v) => { if (over) return; over = true; clearTimeout(timer); clearTimeout(limit); for (const m of silent) stuck.set(m, Date.now() + 300000); fn(v); all.abort(); };
    const limit = setTimeout(() => { console.warn(task, 'gave up', JSON.stringify(tries)); end(no, new Problem('slow')); }, TOTAL);
    const failed = () => {
      if (codes.includes('refused')) return new Problem('refused');
      if (codes.includes('invalid_json')) return new Problem('invalid_json');
      if (codes.length && !codes.includes('rate_limited')) return new Problem('slow');
      const soon = Math.min(...MODELS.map((m) => rest.get(m) || 0)) - Date.now();
      return soon > 180000 ? new Problem('daily_limit') : new Problem('rate_limited', Math.max(3, Math.ceil(soon / 1000)));
    };
    const next = () => {
      clearTimeout(timer); if (over) return;
      const model = free.shift();
      if (!model) { if (!running) end(no, failed()); return; }
      running++; silent.add(model); timer = setTimeout(next, START);
      const mine = timer;
      let begun = false; const row = { model, asked: at() }; tries.push(row);
      one(model, key, prompt, CAREFUL.includes(task) && model.includes('lite') ? 'MEDIUM' : 'LOW', all.signal, () => {
        if (begun) return;
        begun = true; row.began = at(); silent.delete(model);
        if (timer === mine) { clearTimeout(timer); timer = setTimeout(next, WRITE); }
      }).then((answer) => { if (!over) console.log(model, task, 'answered after', Math.round((Date.now() - t0) / 1000), 's'); row.done = at(); end(yes, { answer, by: model, tries }); }, (e) => {
        if (over) return;
        running--; silent.delete(model); codes.push(e instanceof Problem ? e.code : 'slow'); row.failed = [at(), codes.at(-1)];
        if (!(e instanceof Problem)) console.warn(model, task, e.name);
        if (e.code === 'no_key' || codes.filter((c) => c === 'refused').length > 1) end(no, e); else next();
      });
    };
    next();
  });
}
