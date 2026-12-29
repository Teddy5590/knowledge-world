// Everything the game asks the AI, and the checks on what comes back. The words of the requests are in prompts.js.
// On claude.ai, Claude answers in the browser. On the website, the game's own server answers (see web.js).
import { PROMPTS } from './prompts.js';
import * as web from './web.js';

let sample = null, site = false;
export async function start() {
  try { sample = (await window.claude?.use?.('sample')) || null; } catch { sample = null; }
  if (!sample) site = await web.start();
  return ready();
}
export const ready = () => !!sample || (site && web.canAsk());
const ask = (task, data, o) => (sample ? sample.json(PROMPTS[task](data), o) : web.ask(task, data, o.signal));
// The website's free AI has few requests a day, so it writes both languages at once, and one spoiled answer is asked for again.
const tongue = (lang) => (sample ? lang : 'both');
async function again(fn) { try { return await fn(); } catch (e) { if (sample || e.code !== 'invalid_json') throw e; return fn(); } }

export class BadAnswer extends Error { constructor() { super('bad'); this.code = 'invalid_json'; } }
const str = (v, max = 900) => { if (typeof v !== 'string' || !v.trim()) throw new BadAnswer(); return v.trim().slice(0, max); };
const list = (v, min, max) => { if (!Array.isArray(v) || v.length < min) throw new BadAnswer(); return v.slice(0, max); };

// Which language a text is clearly written in ('' when it could be either, such as code or a single term).
export function written(v) {
  const han = (v.match(/[\u3400-\u9fff]/g) || []).length, latin = (v.match(/[a-z]/gi) || []).length;
  return han && han * 3 >= latin ? 'zh' : !han && latin >= 25 ? 'en' : '';
}
// Store a text under the language it is really in. If Claude answered in the wrong one, the other is then seen as missing and gets translated.
const put = (v, lang) => ({ [written(v) || lang]: v });
const text = (v, lang, m) => (v && typeof v === 'object' ? both(v, m) : put(str(v, m), lang));
const both = (v, m) => { const en = str(v?.en, m), zh = str(v?.zh, m); return written(zh) === 'en' && !(zh === en && zh.length <= 60) ? { en } : { en, zh }; };   // the same short text twice is code or a term
// Texts that are not saved must arrive in both languages at once, so that they follow the language switch.
const pair = (v, max) => { const en = str(v?.en, max), zh = str(v?.zh, max); if (written(zh) === 'en' || written(en) === 'zh') throw new BadAnswer(); return { en, zh }; };

export const outline = (sections, signal) => again(() => plan(sections, signal));
async function plan(sections, signal) {
  const ids = new Set(sections.map((s) => s.id));
  const r = await ask('outline', { sections }, { signal });
  if (Array.isArray(r?.regions) && !r.regions.length) { const e = new Error('nothing'); e.code = 'nothing'; throw e; }
  return {
    title: both(r?.course), kind: r.kind === 'test' ? 'test' : 'notes',
    regions: list(r?.regions, 1, 6).map((g) => {
      const secs = [...new Set((Array.isArray(g.sections) ? g.sections : []).map(Number))].filter((n) => ids.has(n)).slice(0, 12);
      if (!secs.length && ids.size < 3) secs.push(...ids);           // a short text: every topic comes from all of it
      if (!secs.length) throw new BadAnswer();
      return { title: both(g.title), summary: both(g.summary), belief: both(g.belief), boss: both(g.boss), sections: secs, built: null };
    }),
  };
}

function question(x, lang, ids, idea) {
  const wrap = (v, m) => text(v, lang, m), sec = ids.has(Number(x?.section)) ? Number(x.section) : null;
  const base = { why: wrap(x?.why), hint: wrap(x?.hint), section: sec, idea };
  if (typeof x.truth === 'boolean') return { type: 'claim', q: wrap(x.claim ?? x.q), truth: x.truth, ...base };
  const options = [x.right, ...list(x.wrong, 2, 3)].map((o) => wrap(o, 300));
  if (new Set(options.map((o) => (o.en || o.zh).toLowerCase())).size !== options.length) throw new BadAnswer();
  return { type: 'choice', q: wrap(x.q), options, ...base };
}

export const region = (world, g, sections, lang, signal) => again(() => stop(world, g, sections, lang, signal));
async function stop(world, g, sections, lang, signal) {
  const own = sections.filter((s) => g.sections.includes(s.id)), ids = new Set(own.map((s) => s.id));
  const r = await ask('region', { title: g.title.en || g.title.zh, summary: g.summary.en || g.summary.zh, belief: g.belief.en || g.belief.zh, test: world.kind === 'test', sections: own, lang: tongue(lang) }, { signal });
  const w = (v) => text(v, lang), idea = (v) => Math.min(2, Math.max(0, Number(v) || 0));
  return {
    lessons: list(r?.lessons, 3, 3).map((l, i) => ({ idea: w(l.idea), teach: w(l.teach), example: w(l.example), section: ids.has(Number(l.section)) ? Number(l.section) : null, check: question(l.check || {}, lang, ids, i) })),
    questions: [...list(r?.battle, 4, 4).map((q) => question(q, lang, ids, idea(q.idea))), ...list(r?.claims, 2, 2).map((q) => question({ ...q, truth: q.truth === true }, lang, ids, idea(q.idea)))],
    taunt: w(r?.taunt), truth: w(r?.truth),
  };
}

// Every text is stored as {en, zh}. This fills in whichever language is missing.
export function gaps(node, to, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (typeof node.en === 'string' || typeof node.zh === 'string') { if (!node[to]) out.push(node); return out; }
  for (const k of Object.keys(node)) gaps(node[k], to, out);
  return out;
}
export async function translate(node, to, signal) {
  const todo = gaps(node, to);
  if (!todo.length) return false;
  // Two rounds: the second one asks only for what is still missing. Long work is split and sent at the same time.
  for (let round = 0; round < 2; round++) {
    const left = todo.filter((t) => !t[to]), parts = [];
    for (let i = 0; i < left.length; i += 35) parts.push(left.slice(i, i + 35));
    if (!parts.length) break;
    const done = await Promise.allSettled(parts.map((p) => part(p, to, signal))), bad = done.find((d) => d.status === 'rejected');
    if (bad && (round || bad.reason?.code !== 'invalid_json')) throw bad.reason;
  }
  if (todo.some((t) => !t[to])) throw new BadAnswer();
  return true;
}
async function part(todo, to, signal) {
  const from = to === 'en' ? 'zh' : 'en';
  const r = await ask('translate', { to, texts: todo.map((t) => t[from]) }, { signal, fast: false });
  todo.forEach((t, i) => { const v = r?.[i + 1]; if (typeof v === 'string' && v.trim() && !(to === 'zh' && t[from].length > 60 && written(v) === 'en')) t[to] = v.trim(); });
}

export async function simpler(lesson, sections, lang, signal) {
  const own = sections.filter((s) => s.id === lesson.section);
  const r = await ask('simpler', { idea: lesson.idea[lang] || lesson.idea.en || lesson.idea.zh, teach: lesson.teach[lang] || lesson.teach.en || lesson.teach.zh, sections: own }, { signal, cache: false });
  return pair(r, 1200);
}

export async function judge(g, answer, signal) {
  const r = await ask('judge', { title: g.title.en || g.title.zh, belief: g.belief.en || g.belief.zh, truth: g.built.truth.en || g.built.truth.zh, answer }, { signal, cache: false });
  if (!['clear', 'partly', 'not_yet'].includes(r?.verdict)) throw new BadAnswer();
  return { verdict: r.verdict, feedback: pair(r.feedback, 600) };
}

export async function fresh(g, ideas, sections, lang, signal) {
  const own = sections.filter((s) => g.sections.includes(s.id)), ids = new Set(own.map((s) => s.id));
  const r = await ask('fresh', { title: g.title.en || g.title.zh, ideas: ideas.map((i) => `${i}: ${Object.values(g.built.lessons[i].idea)[0]}. ${Object.values(g.built.lessons[i].teach)[0]}`), old: g.built.questions.map((q) => Object.values(q.q)[0]), sections: own, lang: tongue(lang) }, { signal, cache: false });
  return list(r, 3, 4).map((q) => question(q, lang, ids, ideas.includes(Number(q.idea)) ? Number(q.idea) : ideas[0]));
}
