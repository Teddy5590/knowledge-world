// The percentage shown while the AI works.
// The AI does not report how far it is. So between two real steps the bar follows the time this step usually takes on this
// device, slows down when it takes longer, and shows 100 only when the work is really done.
import { onSite } from './web.js';
const KEY = 'knowledge-world-pace', running = new Map(), done = new Set();
const usual = onSite() ? { plan: 25, region: 30, fresh: 20 } : { plan: 60, region: 60, fresh: 45 };   // seconds, corrected after every finished step
try { Object.assign(usual, JSON.parse(localStorage.getItem(KEY)) || {}); } catch { /* nothing saved yet */ }

export function begin(id, kind) { if (!running.has(id)) running.set(id, { kind, t0: Date.now() }); }
export function end(id, worked) {
  const r = running.get(id); running.delete(id);
  if (!r || !worked) return;
  usual[r.kind] = Math.min(120, Math.max(8, (usual[r.kind] + (Date.now() - r.t0) / 1000) / 2));
  try { localStorage.setItem(KEY, JSON.stringify(usual)); } catch { /* private window */ }
}
// 0 to 1: even up to 0.8, then ever slower, so it never stands still and never arrives too early.
export function part(id) {
  const r = running.get(id); if (!r) return 0;
  const x = (Date.now() - r.t0) / 1000 / usual[r.kind];
  return x < 0.8 ? x : 1 - 0.2 * Math.exp(-(x - 0.8) / 0.5);
}
export const isDone = (id) => done.has(id);
// Shows 100 for a moment before the next screen comes.
export async function full(id, redraw) { done.add(id); redraw(); await new Promise((k) => setTimeout(k, 900)); done.delete(id); }
