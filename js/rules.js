// The rules of the game. Change the numbers here to change how it plays.
export const MERIT = { check: 5, boss: 30, clear: 20, partly: 10, review: 15, final: 60, helped: 10 };
export const BOSS = { hits: 5, focus: 3 };
export const FINALE = { hits: 8, focus: 4 };
export const REVIEW_DAYS = [1, 3, 7, 14, 30]; // a place fades after this many days, longer each time you review it
const DAY = 864e5;

// How well each idea is known: 0 not seen, 1 seen but shaky, 2 checked, 3 used against the monster.
export const progress = (g) => (g.p ||= { know: [0, 0, 0], won: 0, level: 0, last: 0, tries: 0, fresh: [] });
export const toLearn = (g) => progress(g).know.flatMap((k, i) => (k < 2 ? [i] : []));

export function status(world, r, now) {
  if (r === 'final') return world.finalWon ? 'won' : world.regions.every((g) => progress(g).won) ? 'ready' : 'locked';
  const g = world.regions[r], p = progress(g);
  if (p.won) return now >= p.last + REVIEW_DAYS[Math.min(p.level, 4)] * DAY ? 'due' : 'won';
  if (r > 0 && !progress(world.regions[r - 1]).won) return 'locked';
  return toLearn(g).length ? 'open' : 'ready';
}
export const share = (world) => (world.regions.filter((g) => progress(g).won).length + (world.finalWon ? 1 : 0)) / (world.regions.length + 1);

export function shuffle(a) {
  const o = [...a];
  for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; }
  return o;
}

// A question is named by [region, kind, number]: kind 'l' lesson check, 'q' battle, 'f' fresh from Claude.
export const find = (world, [r, k, i]) => { const g = world.regions[r]; return k === 'l' ? g.built.lessons[i].check : k === 'q' ? g.built.questions[i] : g.p.fresh[i]; };
export const orderFor = (q) => (q.type === 'claim' ? [0, 1] : shuffle(q.options.map((_, i) => i)));
export const isRight = (q, pick) => (q.type === 'claim' ? (pick === 0) === q.truth : pick === 0);

const turn = (world, b) => { b.order = orderFor(find(world, b.queue[0])); b.wrong = []; b.phase = 'ask'; b.mood = ''; return b; };

export function startBattle(world, r) {
  const g = world.regions[r], p = progress(g);
  const pool = g.built.questions.map((_, i) => [r, 'q', i]);
  const queue = p.fresh.length ? [...shuffle(p.fresh.map((_, i) => [r, 'f', i])), ...shuffle(pool)] : [...pool.slice(0, 2), ...shuffle(pool.slice(2))];
  return turn(world, { kind: 'boss', r, queue, hp: BOSS.hits, max: BOSS.hits, focus: BOSS.focus, full: BOSS.focus, missed: [] });
}
export function startFinal(world) {
  const all = world.regions.flatMap((g, r) => g.built.questions.map((_, i) => ({ ref: [r, 'q', i], miss: progress(g).missed?.includes(i) ? 0 : 1, x: Math.random() })));
  const queue = all.sort((a, b) => a.miss - b.miss || a.x - b.x).map((a) => a.ref);
  return turn(world, { kind: 'final', r: 'final', queue, hp: FINALE.hits, max: FINALE.hits, focus: FINALE.focus, full: FINALE.focus, missed: [] });
}
export function startReview(world, r) {
  const g = world.regions[r], miss = progress(g).missed || [];
  const queue = [...shuffle(miss), ...shuffle(g.built.questions.map((_, i) => i).filter((i) => !miss.includes(i)))].slice(0, 3).map((i) => [r, 'q', i]);
  return turn(world, { kind: 'review', r, queue, hp: 3, max: 3, focus: 99, full: 0, missed: [] });
}

// One answer. Only a right answer on the first try hurts the monster; a missed question comes back later.
export function answer(world, b, pick) {
  if (b.phase !== 'ask' && b.phase !== 'hint') return b;
  const ref = b.queue[0], q = find(world, ref), first = b.phase === 'ask', p = progress(world.regions[ref[0]]);
  if (isRight(q, pick)) {
    b.phase = 'right'; b.picked = pick; b.clean = first;
    if (first) { b.hp -= 1; b.mood = 'hit'; p.know[q.idea] = 3; if (ref[1] === 'q') p.missed = (p.missed || []).filter((i) => i !== ref[2]); }
    return b;
  }
  b.wrong.push(pick);
  b.mood = 'grow';
  if (first) {
    b.focus -= 1; b.missed.push([ref[0], q.idea]);
    if (ref[1] === 'q') p.missed = [...new Set([...(p.missed || []), ref[2]])];
  }
  b.phase = b.focus <= 0 ? 'lost' : 'hint';
  return b;
}
export function next(world, b) {
  const ref = b.queue.shift();
  if (b.hp <= 0) { b.phase = b.kind === 'boss' ? 'explain' : 'won'; b.mood = ''; return b; }
  if (!b.clean) b.queue.push(ref);
  if (!b.queue.length) b.queue = shuffle(world.regions.flatMap((g, r) => (b.kind === 'final' || r === b.r ? g.built.questions.map((_, i) => [r, 'q', i]) : [])));
  return turn(world, b);
}
// Losing sends the player back to the ideas that were missed, and nothing else.
export function lose(world, b) {
  for (const [r, i] of b.missed) progress(world.regions[r]).know[i] = 1;
  if (b.kind === 'boss') progress(world.regions[b.r]).tries += 1;
}
