// The guides, the misunderstanding monsters and the player are drawn here in code. The campus pictures are in map.js.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const units = (s) => [...s].reduce((n, c) => n + (c.codePointAt(0) > 0x2e80 ? 2 : 1), 0);
export function clip(s, max) {
  if (units(s) <= max) return s;
  let out = '', n = 0;
  for (const c of s) { n += c.codePointAt(0) > 0x2e80 ? 2 : 1; if (n > max - 1) break; out += c; }
  return out.trimEnd() + '…';
}
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// The player on the map.
export const walker = () => `<svg viewBox="-20 -66 40 72" aria-hidden="true"><ellipse cx="0" cy="1" rx="15" ry="4" fill="#0b2421" opacity=".45"/><path fill="#23405e" d="M-9 0v-20h7l2 12l2-12h7V0h-6v-8h-6v8z"/><path fill="#fff" d="M-11-18q0-22 11-22t11 22z"/><path fill="#e0467a" d="M-15-20q-2-16 6-18v20q-8 2-9-2z"/><circle fill="#f2c9a5" cy="-49" r="11"/><path fill="#2b2320" d="M-12-48q-1-15 12-15t12 15q-5-7-12-7t-12 7z"/></svg>`;

const INK = [['#5a2f78', '#3b1c54', '#a87bd0'], ['#1f5c74', '#113d50', '#6fb9d1'], ['#8a2f4a', '#5c1a2f', '#e08aa2'], ['#4b5a22', '#303b12', '#b1c567'], ['#7a4a1c', '#50300f', '#e0ac6b'], ['#33418a', '#1e2860', '#8b9be6'], ['#66608c', '#453f66', '#b9b2e0']];
const BODY = [
  'M150 34C226 18 286 84 272 158C266 214 226 236 150 236S36 216 28 158C16 84 72 20 150 34Z',
  'M48 236C18 176 40 128 60 112L44 52L98 84L122 26L152 76L186 24L204 84L260 54L240 114C264 136 280 178 252 236Z',
  'M150 18C218 18 236 78 234 132L244 236L212 214L184 238L150 214L116 238L88 214L56 236L66 132C62 78 82 18 150 18Z',
  'M22 192C14 130 60 104 84 104C80 58 124 52 138 88H164C178 52 222 58 216 104C246 106 286 132 278 192C274 232 226 236 150 236S28 232 22 192Z',
  'M70 230C14 226 10 166 48 152C22 108 68 70 104 88C116 34 194 32 204 84C248 68 286 112 256 152C296 170 284 228 232 230C200 246 104 246 70 230Z',
];
export function monster(seed, mood = '') {
  const [c, dk, hi] = INK[seed % 7], b = BODY[seed % 5], id = 'mb' + seed;
  const eyes = [[[112, 128, 27], [190, 128, 27]], [[150, 138, 36]], [[116, 104, 20], [150, 92, 17], [184, 104, 20]], [[104, 98, 20], [196, 98, 20]], [[106, 132, 24], [160, 120, 30], [212, 140, 18]]][seed % 5];
  const my = [186, 194, 162, 170, 190][seed % 5], hit = mood === 'hit';
  return `<svg class="monster ${mood}" viewBox="0 0 300 262" aria-hidden="true"><defs><clipPath id="${id}"><path d="${b}"/></clipPath></defs>
  <ellipse cx="150" cy="244" rx="122" ry="14" fill="#000" opacity=".28"/>
  <path fill="${c}" d="M40 180q-34 8-34 40q20-4 26-18q0 18 14 22zM262 180q34 8 34 40q-20-4-26-18q0 18-14 22z"/>
  <path fill="${c}" d="${b}"/><g clip-path="url(#${id})"><path fill="${dk}" d="M196 0H320V262H60Q230 220 196 0Z" opacity=".7"/><path fill="${hi}" opacity=".5" d="M58 96Q80 48 128 40Q90 68 78 112Q66 118 58 96Z"/>${many(4, (i) => `<circle cx="${70 + i * 52}" cy="${214 + (i % 2) * 10}" r="${7 + (i % 3) * 3}" fill="${dk}"/>`)}</g>
  ${eyes.map(([x, y, r], i) => hit ? `<path d="M${x - r * .7} ${y - r * .6}L${x + r * .7} ${y + r * .6}M${x + r * .7} ${y - r * .6}L${x - r * .7} ${y + r * .6}" stroke="#fff" stroke-width="7" stroke-linecap="round"/>` : `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff"/><circle cx="${x + r * .16}" cy="${y + r * .18}" r="${r * .5}" fill="#17131f"/><circle cx="${x + r * .32}" cy="${y - r * .02}" r="${r * .15}" fill="#fff"/><path d="M${x - r * 1.05} ${y - r * (i % 2 ? 1.02 : .62)}L${x + r * 1.05} ${y - r * (i % 2 ? .62 : 1.02)}L${x + r} ${y - r * 1.35}L${x - r} ${y - r * 1.35}Z" fill="${c}"/>`).join('')}
  ${hit ? `<ellipse cx="150" cy="${my + 6}" rx="20" ry="15" fill="#17131f"/>` : `<path fill="#17131f" d="M98 ${my}Q150 ${my + 16} 204 ${my - 4}Q188 ${my + 38} 150 ${my + 38}T98 ${my}Z"/><path fill="#fff" d="M112 ${my + 4}l12 15l11-12zM166 ${my + 7}l12 11l9-15z"/>`}</svg>`;
}

const HAIR = ['#2b2320', '#4a2f22', '#1d1a24', '#6d6a72', '', '#3a2a20', '#2b2320'], COAT = ['#2c6e63', '#23405e', '#e0467a', '#7a4a86', '', '#ffffff', '#23405e'];
export function guide(i) {
  if (i === 4) return `<svg class="guide" viewBox="0 0 120 120" aria-hidden="true"><path fill="#c98842" d="M24 120Q18 78 40 66H80Q102 78 96 120Z"/><path fill="#fff" d="M46 120Q44 88 60 86Q76 88 74 120Z"/><path fill="#c98842" d="M22 56L24 16L46 30Q60 26 74 30L96 16L98 56Q98 84 60 84T22 56Z"/><path fill="#a56a2c" d="M54 28h12l-3 16h-6zM24 48l14 4l-13 5zM96 48l-14 4l13 5z"/><path fill="#fff" d="M46 62Q60 54 74 62Q74 80 60 80T46 62Z"/><circle cx="44" cy="52" r="6" fill="#1c2a22"/><circle cx="76" cy="52" r="6" fill="#1c2a22"/><circle cx="46" cy="50" r="2" fill="#fff"/><circle cx="78" cy="50" r="2" fill="#fff"/><path fill="#e0467a" d="M56 63h8l-4 5z"/><path d="M60 68v4M52 74q8 5 16 0" stroke="#1c2a22" stroke-width="2" fill="none"/></svg>`;
  const long = i === 2 || i === 3 || i === 0;
  return `<svg class="guide" viewBox="0 0 120 120" aria-hidden="true">${long ? `<path fill="${HAIR[i]}" d="M24 92Q20 22 60 18T96 92Z"/>` : ''}<path fill="${COAT[i]}" d="M12 120Q14 90 44 86H76Q106 90 108 120Z"/>${i === 5 ? '<path fill="#23405e" d="M50 86h20l-10 26z"/>' : '<path fill="#fff" d="M46 86L60 104L74 86Z"/>'}<path fill="#dfa982" d="M50 72h20v16q-10 9-20 0z"/><ellipse cx="60" cy="54" rx="26" ry="29" fill="#f4cba8"/><path fill="${HAIR[i]}" d="M32 56Q28 20 60 18T88 56Q84 38 70 34Q50 44 38 38Q34 44 32 56Z"/><circle cx="50" cy="57" r="3.4" fill="#231c1a"/><circle cx="71" cy="57" r="3.4" fill="#231c1a"/>${i === 3 || i === 5 || i === 0 ? '<g fill="none" stroke="#3a4a52" stroke-width="2.4"><circle cx="50" cy="57" r="9"/><circle cx="71" cy="57" r="9"/><path d="M59 56h3"/></g>' : ''}<path d="M52 70q8 7 17 0" stroke="#a8453f" stroke-width="2.6" fill="none" stroke-linecap="round"/><circle cx="41" cy="66" r="4" fill="#ef9d8d" opacity=".6"/><circle cx="80" cy="66" r="4" fill="#ef9d8d" opacity=".6"/></svg>`;
}
