// Everything that visitors send is rebuilt here field by field. Anything unexpected is dropped or refused,
// so one player can never break the page for the others.
export class Bad extends Error {}
const text = (v, max) => { if (typeof v !== 'string' || !v.trim()) throw new Bad(); return v.trim().slice(0, max); };
const maybe = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v, min, max) => { if (!Array.isArray(v) || v.length < min || v.length > max) throw new Bad(); return v; };
const id = (v) => { if (typeof v !== 'string' || !/^[a-z0-9-]{1,60}$/i.test(v)) throw new Bad(); return v; };
const whole = (v, min, max) => { if (!Number.isInteger(v) || v < min || v > max) throw new Bad(); return v; };
const one = (v, all) => { if (!all.includes(v)) throw new Bad(); return v; };
const two = (v, max = 1500) => ({ en: text(v?.en, max), zh: text(v?.zh, max) });
const lang = (v) => one(v, ['en', 'zh', 'both']);

const sections = (v, min = 1) => list(v, min, 1200).map((s) => ({ id: whole(s?.id, 0, 99999), kind: one(s.kind, ['slide', 'page', 'part']), n: whole(s.n, 0, 99999), file: maybe(s.file, 120), text: maybe(s.text, 40000) })).filter((s) => s.text);

export const TASK = {
  outline: (d) => ({ sections: sections(d.sections) }),
  region: (d) => ({ title: text(d.title, 200), summary: text(d.summary, 600), belief: text(d.belief, 600), test: d.test === true, sections: sections(d.sections), lang: lang(d.lang) }),
  translate: (d) => ({ to: one(d.to, ['en', 'zh']), texts: list(d.texts, 1, 40).map((t) => text(t, 1500)) }),
  simpler: (d) => ({ idea: text(d.idea, 300), teach: text(d.teach, 1500), sections: sections(d.sections, 0) }),
  judge: (d) => ({ title: text(d.title, 200), belief: text(d.belief, 600), truth: text(d.truth, 1500), answer: text(d.answer, 2000) }),
  fresh: (d) => ({ title: text(d.title, 200), ideas: list(d.ideas, 1, 3).map((t) => text(t, 1500)), old: list(d.old, 0, 20).map((t) => text(t, 1500)), sections: sections(d.sections), lang: lang(d.lang) }),
};

const section = (v) => (Number.isInteger(v) ? v : null), idea = (v) => whole(v, 0, 2);
function question(q) {
  const base = { q: two(q?.q), why: two(q.why), hint: two(q.hint), section: section(q.section), idea: idea(q.idea) };
  return q.type === 'claim' ? { type: 'claim', truth: q.truth === true, ...base } : { type: one(q.type, ['choice']), options: list(q.options, 3, 4).map((o) => two(o, 300)), ...base };
}
const world = (w) => ({
  id: id(w?.id), title: two(w.title, 200), kind: one(w.kind, ['notes', 'test']),
  regions: list(w.regions, 1, 6).map((g) => ({
    title: two(g?.title, 200), summary: two(g.summary, 600), belief: two(g.belief, 600), boss: two(g.boss, 200), sections: list(g.sections, 1, 12).map((n) => whole(n, 0, 99999)),
    built: { lessons: list(g.built?.lessons, 3, 3).map((l) => ({ idea: two(l?.idea, 300), teach: two(l.teach), example: two(l.example), section: section(l.section), check: question(l.check) })), questions: list(g.built.questions, 6, 6).map(question), taunt: two(g.built.taunt, 600), truth: two(g.built.truth) },
  })),
});
export const SHARE = {
  worlds: (b) => ({ name: maybe(b.name, 40), worlds: list(b.worlds, 0, 4).map(world) }),
  hints: (b) => ({ name: maybe(b.name, 40), items: list(b.items, 0, 300).map((x) => ({ id: id(x?.id), w: id(x.w), q: id(x.q), text: text(x.text, 200) })) }),
  thanks: (b) => { const all = Object.entries(b.to || {}); if (all.length > 2000) throw new Bad(); return { to: Object.fromEntries(all.map(([k, v]) => [id(k), text(v, 60)])) }; },
};
export const worldId = id;
