// The campus maps: two pictures of the same view, one in the mist and one in the morning sun.
// The sunny picture shows through a soft hole around each place, and the hole gets brighter as the place is learned.
import { PLACES, CAMPUSES } from './places.js';
import { VIEW, LAWN } from './view.js';
import { esc, clip, walker } from './art.js';

const pct = (n) => (n * 100).toFixed(1) + '%';
const src = (c, light) => `img/${CAMPUSES[c].id}-${light}.webp`;
export const thumb = (c, light) => `img/${CAMPUSES[c].id}-${light}-small.webp`;
const photo = (c, light, attrs = '') => `<img src="${src(c, light)}" width="1920" height="1200" alt="" decoding="async" ${attrs}>`;
const hole = (i) => { const [x0, y0, x1, y1] = VIEW[PLACES[i].id].box; return `--x:${pct((x0 + x1) / 2)};--y:${pct((y0 + y1) / 2)};--rx:${pct(Math.max(0.11, (x1 - x0) * 0.8))};--ry:${pct(Math.max(0.12, (y1 - y0) * 0.95))}`; };
const lotus = '<svg viewBox="-12 -14 24 18" aria-hidden="true"><path fill="#f7a3bf" d="M-11-3Q-6-4-4 2Q-10 2-11-3ZM11-3Q6-4 4 2Q10 2 11-3Z"/><path fill="#ff7fab" d="M-8-9Q-2-7-1 2Q-8 0-8-9ZM8-9Q2-7 1 2Q8 0 8-9Z"/><path fill="#ffd6e4" d="M0-13Q5-5 0 3Q-5-5 0-13Z"/></svg>';
const ICON = { ready: '<path d="M-5-5L5 5M5-5L-5 5"/>', due: '<path d="M-5-3a6 6 0 1 1-1 5M-6-7v5h5"/>', open: '<path d="M-6-5q4-2 6 1q2-3 6-1v9q-4-2-6 1q-2-3-6-1z"/>', won: '<path d="M-6 0L-2 5L6-5"/>', locked: '<path d="M-5-1h10v7h-10zM-3-1v-3a3 3 0 0 1 6 0v3"/>' };

// One campus. states: [{ s: 'locked' | 'open' | 'ready' | 'due' | 'won', topic, say }] by place index; places without a state are not on this route.
export function campus(c, { states = [], T, names = {}, here = -1, flowers = 0 }) {
  const on = PLACES.map((p, i) => i).filter((i) => PLACES[i].campus === c && states[i]), all = on.length > 0 && on.every((i) => states[i].s === 'won');
  const spots = LAWN[CAMPUSES[c].id].filter((_, k) => k * 3 + c < flowers);
  const title = (i) => { const p = PLACES[i], n = names[p.id] || {}; return T(n.en || p.en, n.zh || p.zh); };
  const at = here >= 0 && PLACES[here].campus === c ? VIEW[PLACES[here].id].door : null;
  return `<div class="view" role="group" aria-label="${esc(T('Map of ' + CAMPUSES[c].en, CAMPUSES[c].zh + '地圖'))}">${photo(c, 'mist')}
  ${all ? photo(c, 'sun', 'class="sun whole"') : ''}${on.map((i) => photo(c, 'sun', `class="sun ${states[i].s}" data-place="${i}" style="${hole(i)}"`)).join('')}
  ${on.map((i) => `<div class="fog ${states[i].s}" data-place="${i}" style="${hole(i)}"><i></i><i></i></div>`).join('')}
  ${spots.map(([x, y]) => `<span class="lotus" style="left:${pct(x)};top:${pct(y)};--s:${(0.5 + y * 0.9).toFixed(2)}">${lotus}</span>`).join('')}
  <svg class="stems" viewBox="0 0 160 100" aria-hidden="true">${on.map((i) => { const [x, y] = VIEW[PLACES[i].id].top; return `<g class="${states[i].s}" data-place="${i}">${['sign', 'near'].map((k) => `<path class="${k}s" d="M${PLACES[i][k][0] * 160} ${PLACES[i][k][1] * 100}L${x * 160} ${y * 100}"/>`).join('')}<circle cx="${x * 160}" cy="${y * 100}" r=".7"/></g>`; }).join('')}</svg>
  ${at ? `<span class="me" style="left:${pct(at[0])};top:${pct(at[1])}">${walker()}</span>` : ''}
  ${on.map((i) => { const st = states[i], { sign, near } = PLACES[i]; return `<button type="button" class="sign ${st.s}" data-place="${i}" data-act="place" data-i="${i}" style="--x:${pct(sign[0])};--y:${pct(sign[1])};--nx:${pct(near[0])};--ny:${pct(near[1])}" aria-label="${esc(`${title(i)}: ${st.topic}. ${st.say}`)}"><svg viewBox="-9 -9 18 18" aria-hidden="true">${ICON[st.s]}</svg><span><b>${esc(title(i))}</b><span>${esc(clip(st.topic, 30))}</span></span></button>`; }).join('')}</div>`;
}

// A picture behind a title or a message: misty, sunny, or the mist lifting from one side.
export const backdrop = (c, light) => `<div class="back ${light}" aria-hidden="true">${light === 'sun' ? '' : photo(c, 'mist')}${light === 'mist' ? '' : photo(c, 'sun')}</div>`;
