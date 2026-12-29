// The website version, for example on GitHub Pages. There is no claude.ai around the page there, so the game's own server
// answers the AI requests and keeps what classmates share. Courses, uploads and progress stay in the player's own browser.
import { SERVER } from './config.js';

const KEY = 'knowledge-world-key';
let hello = null, id = null, canAskAi = false;

// A random secret made in this browser. The server only knows its fingerprint, which is the player's id.
function secret() {
  let k = null; try { k = localStorage.getItem(KEY); } catch { /* blocked */ }
  if (!k) { k = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join(''); try { localStorage.setItem(KEY, k); } catch { /* this visit only */ } }
  return k;
}
const key = secret();
const problem = (code, more) => Object.assign(new Error(code), { code }, more);

async function call(body, signal) {
  let r;
  try { r = await fetch(SERVER, { method: 'POST', headers: { 'content-type': 'application/json', 'x-player': key }, body: JSON.stringify(body), signal }); } catch { throw problem(signal?.aborted ? 'cancelled' : 'offline'); }
  const d = await r.json().catch(() => null);
  if (signal?.aborted) throw problem('cancelled');
  if (!r.ok || !d) throw problem(d?.error || 'slow', { wait: d?.wait });
  return d;
}

export const onSite = () => !window.claude;
export const start = () => (hello ||= (async () => {
  if (!SERVER || !onSite()) return false;
  try { const d = await call({ do: 'hello' }); id = d.id; canAskAi = d.ai; return true; } catch { hello = null; return false; }
})());
export const canAsk = () => canAskAi;

const pause = (s, signal) => new Promise((ok, no) => { const t = setTimeout(ok, s * 1000); signal?.addEventListener('abort', () => { clearTimeout(t); no(problem('cancelled')); }); });
// The free AI allows a few requests a minute. When a whole class uploads at once, wait for the next free moment.
export async function ask(task, data, signal) {
  for (let n = 0; ; n++) {
    const t0 = Date.now();
    try { return (await call({ do: 'ask', task, data, again: n > 0 }, signal)).answer; } catch (e) {
      if (!n && (e.code === 'slow' || (e.code === 'offline' && Date.now() - t0 > 5000))) continue;                      // once more: now another model is asked first
      if (e.code !== 'rate_limited' || !e.wait || n >= 4) throw e;
      await pause(e.wait + Math.random() * 6, signal);
    }
  }
}

export const world = (by, w) => call({ do: 'world', by, id: w }).then((d) => d.world);

// The same small set of calls that claude.ai offers for saving, so that store.js works in both places.
const EVERY = 25, seen = { worlds: {}, hints: {}, thanks: {} }, listeners = {};
let since = null, timer = null, busy = false;
async function look() {
  clearTimeout(timer);
  if (!busy && !document.hidden) {
    busy = true;
    try {
      const d = await call({ do: 'shared', since }), first = since === null, changed = new Set(first ? Object.keys(listeners) : []);
      for (const x of d.docs) if (seen[x.kind] && (first || x.owner !== id)) { seen[x.kind][x.owner] = x.body; changed.add(x.kind); }
      since = d.now;
      for (const k of changed) listeners[k]?.ok(Object.entries(seen[k]));
    } catch (e) { if (since === null) Object.values(listeners).forEach((l) => l.no(e)); }
    busy = false;
  }
  timer = setTimeout(look, EVERY * 1000);
}
const docs = (list) => ({ docs: list.map(([k, body]) => ({ id: k, data: () => body })) });
const db = {
  doc: (path) => {
    const [kind] = path.split('/'), own = kind === 'data';           // private things stay in this browser
    const set = async (body) => { if (own) return; seen[kind][id] = body; await call({ do: 'share', kind, body }); };
    return { set, delete: () => set(null) };
  },
  collection: (name) => ({
    get: async () => docs([]),
    onSnapshot: (ok, no) => { listeners[name] = { ok: (list) => ok(docs(list)), no }; clearTimeout(timer); timer = setTimeout(look, 0); },
  }),
};
export async function use(name) {
  if (!onSite()) return window.claude.use?.(name)?.catch?.(() => null) ?? null;
  return (await start()) ? { db, user: { id: async () => id } }[name] ?? null : null;
}
if (SERVER && onSite()) document.addEventListener('visibilitychange', () => { if (!document.hidden && since !== null) look(); });
