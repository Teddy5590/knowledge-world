// The screens of the game and what happens when you press things.
import { CAMPUSES, PLACES, FINAL, placeOf } from './places.js';
import { monster, guide, esc } from './art.js';
import { campus, backdrop, thumb } from './map.js';
import * as files from './files.js';
import * as ai from './ai.js';
import * as store from './store.js';
import { onSite } from './web.js';
import * as pace from './progress.js';
import { icon } from './icons.js';
import * as R from './rules.js';
import { sampleWorld, SAMPLE_SECTIONS } from './sample.js';

const root = document.getElementById('app'), D = store.data;
let S = { view: 'home', w: '', r: null, study: null, b: null, sheet: null, form: { answer: '', hint: '', paste: '' }, pasteOpen: false, note: null, here: -1, simple: null, verdict: null, looks: 0, gain: 0 };
const builds = [];                    // courses being made: they go on while the player does something else
let job = null;                       // the running question to the AI, with its Stop control
const building = {}, translating = {}, failed = new Set(); // region work in progress, so nothing is asked twice

// ---------- language ----------
const lang = () => D.me.lang || (/^zh/i.test(navigator.language) ? 'zh' : 'en');
const T = (en, zh) => (lang() === 'zh' ? zh : en);
const t = (x) => (x ? x[lang()] || x.en || x.zh || '' : '');
const h = (x) => esc(t(x));
const num = (n) => Number(n || 0).toLocaleString('en');

const now = () => Date.now() + (D.me.days || 0) * 864e5;
const world = () => D.worlds[S.w];
const region = () => world()?.regions[S.r];
const origin = (w) => w.origin || w.id;
const placeName = (i) => { const n = D.me.names[PLACES[i].id] || {}; return T(n.en || PLACES[i].en, n.zh || PLACES[i].zh); };
// "Go to the Library", but "Go to Mei's Cafe" once a place has been renamed.
const the = (i, up) => T(D.me.names[PLACES[i].id]?.en ? placeName(i) : (up ? 'The ' : 'the ') + placeName(i), placeName(i));
const guideName = (i) => (D.me.names[PLACES[i].id]?.guide) || T(PLACES[i].guide.en, PLACES[i].guide.zh);
const label = (s) => (s.kind === 'slide' ? T('Slide ', '投影片 ') : s.kind === 'page' ? T('Page ', '第 ') : T('Part ', '第 ')) + s.n + (s.kind === 'page' ? T('', ' 頁') : s.kind === 'part' ? T('', ' 段') : '');

const PROBLEM = {
  big: () => T(`is larger than ${files.MAX_MB} MB. Try a smaller file.`, `超過 ${files.MAX_MB} MB，請換小一點的檔案。`),
  old: () => T('is in an old Office format. Save it as .pptx or .docx, then upload it again.', '是舊版 Office 格式。請另存成 .pptx 或 .docx 再上傳。'),
  type: () => T('cannot be read here. Use PowerPoint (.pptx), PDF, Word (.docx) or a text file.', '無法讀取。請使用 PowerPoint（.pptx）、PDF、Word（.docx）或文字檔。'),
  empty: () => T('has almost no text. It may be scanned pictures, which this version cannot read yet.', '幾乎沒有文字，可能是掃描圖片，這個版本還無法讀取。'),
  damaged: () => T('could not be opened. It may be damaged.', '無法開啟，檔案可能已損壞。'),
  password: () => T('is locked with a password. Remove the password first.', '有密碼保護，請先移除密碼。'),
  library: () => T('needs a reader that did not load. Check your connection and try again.', '需要的讀取工具沒有載入，請檢查網路後再試一次。'),
};
// Who writes the lessons: Claude on claude.ai, the server's AI on the website.
const AI = (first) => (onSite() ? T(first ? 'The AI' : 'the AI', ' AI ') : T('Claude', ' Claude '));
const trouble = (e) => ({
  nothing: T(`${AI(1)} found nothing to teach in this file. Try one with more course content.`, `${AI().trim()} 在這個檔案裡找不到可以教的內容，請換一份課程內容較多的檔案。`),
  not_granted: T('Claude was not allowed, so no new content can be made. Reload the page to be asked again.', '你沒有允許使用 Claude，所以無法產生新內容。重新載入頁面會再次詢問。'),
  rate_limited: onSite() ? T('Many people are using the AI right now. Wait a minute and try again.', '現在很多人在使用 AI，請等一分鐘再試。') : T('Claude is busy, or your usage limit is reached. Wait a little and try again.', 'Claude 忙碌中，或已達使用上限。請稍後再試。'),
  daily_limit: T('The free AI has no requests left today. It starts again at about 4 pm Taiwan time. Courses that are already made still work.', '今天的免費 AI 次數已用完，大約台灣時間下午 4 點會重新開始。已經做好的課程仍然可以玩。'),
  player_limit: T('You have reached today\'s limit for new lessons, so that everyone gets a turn. Try again tomorrow.', '你今天產生新課程的次數已達上限，讓大家都有機會使用。請明天再試。'),
  no_key: T('The AI key of this website is missing or no longer works. Please tell the person who runs it.', '這個網站的 AI 金鑰尚未設定或已失效，請通知網站管理者。'),
  offline: T('The game\'s server could not be reached. Check your connection and try again.', '無法連上遊戲伺服器，請檢查網路後再試一次。'),
  slow: T('The AI took too long to answer. Please try again.', 'AI 回應時間過長，請再試一次。'),
  refused: T(`${AI(1)} could not work with this content. Try another file.`, `${AI().trim()} 無法處理這份內容，請換一個檔案。`),
  prompt_too_large: T('This file is too long. Try one chapter at a time.', '檔案太長了，請一次上傳一個章節。'),
  invalid_json: T('The answer came back incomplete. Please try again.', '傳回的內容不完整，請再試一次。'),
  session_expired: T('Sign in to Claude again, then retry.', '請重新登入 Claude 再試一次。'),
}[e?.code] || T(`Something went wrong while asking ${AI()}. Please try again.`, `詢問${AI()}時發生問題，請再試一次。`));

// ---------- merit ----------
function earn(n, why) {
  D.me.learn += n; S.gain += n;
  D.me.merit = [{ at: Date.now(), n, why }, ...D.me.merit].slice(0, 200); (D.me.seen ||= {})[n] = 1;
  store.saveMe();
}
const thanked = () => { const me = store.myId(); return me ? Object.values(D.thanks).reduce((n, d) => n + Object.values(d.to || {}).filter((a) => a === me).length, 0) : 0; };
const merit = () => D.me.learn + thanked() * R.MERIT.helped;

// ---------- working with Claude ----------
const sections = (w) => (w.sample ? SAMPLE_SECTIONS : D.sections[w.id] || []);

function build(w, r, signal) {
  const key = w.id + ':' + r, g = w.regions[r];
  if (g.built) return Promise.resolve(g.built);
  pace.begin(key, 'region');
  return (building[key] ||= ai.region(w, g, sections(w), lang(), signal).then((b) => {
    pace.end(key, true); g.built = b; store.saveWorld(w); translate(w, r); return b;
  }).finally(() => { pace.end(key); delete building[key]; }));
}
// The second language is written quietly after the first, so switching is usually instant. The language on screen comes first.
function translate(w, r) {
  const g = w.regions[r], key = w.id + ':' + r;
  if (!ai.ready() || !g.built || translating[key]) return translating[key];
  const to = [lang(), lang() === 'zh' ? 'en' : 'zh'].find((l) => ai.gaps(g, l).length);
  if (!to) return null;
  failed.delete(key);
  return (translating[key] = ai.translate(g, to).then(() => true, () => { failed.add(key); return false; }).then((ok) => {
    delete translating[key]; store.saveWorld(w); if (!typing()) render();
    return ok ? translate(w, r) : null;
  }));
}
const missing = (w, r) => !!w.regions[r]?.built && ai.gaps(w.regions[r], lang()).length > 0;
const inView = (w) => (S.r === 'final' ? w.regions.map((_, r) => r) : typeof S.r === 'number' ? [S.r] : []);
// Shown when a lesson is not in the chosen language yet, so nobody wonders why it is in the other one.
function untranslated() {
  const w = world(), rs = inView(w).filter((r) => missing(w, r));
  if (!rs.length) return '';
  const busy = rs.some((r) => translating[w.id + ':' + r]);
  return `<div class="wrap"><p class="note" role="status">${busy ? T('Translating this into English…', '正在翻譯成中文…') : `${T('This part is not in English yet.', '這個部分還沒有中文。')} ${ai.ready() ? `<button type="button" class="link" data-act="retranslate">${T('Translate it now', '現在翻譯')}</button>` : ''}`}</p></div>`;
}

// A course is built in steps: read the files, wait for a turn, find the topics, prepare the first lessons.
// at: 'read', 'wait', 'plan', then 'ready' or 'failed'. Files are read at once, but the AI plans one course at a time.
const MOST = 3, busy = (b) => ['read', 'wait', 'plan'].includes(b.at);
const current = () => builds.find((b) => b.id === S.build);
let late = false;                      // a redraw that waits until the player has finished typing
const show = () => { if (typing()) late = true; else render(); };
function drop(b) { b.ctl.abort(); const i = builds.indexOf(b); if (i >= 0) builds.splice(i, 1); }
function create(read, names) {
  if (builds.filter(busy).length >= MOST) { S.note = () => T(`${MOST} courses are already being built. Add this one when the first is ready.`, `已經有 ${MOST} 門課程正在建立，請等其中一門完成後再加入。`); render(); return; }
  const b = { id: 'b' + Date.now().toString(36), names, name: names[0] || '', read, at: 'read', ctl: new AbortController(), marks: {}, k: 0 };
  builds.push(b); S.build = b.id; go('making'); reading(b);
}
function fail(b, e) {
  if (e?.code === 'cancelled' || b.ctl.signal.aborted) return;
  const file = e instanceof files.FileProblem;
  if (!file && !e?.code) console.error(e);
  b.at = 'failed'; b.again = !!b.secs; b.why = () => (file ? `${e.fileName || T('This file', '這個檔案')} ${PROBLEM[e.code]()}` : trouble(e));
  if (file && S.view === 'making' && S.build === b.id) { S.note = b.why; drop(b); go('home', { keep: true }); return; }   // another file has to be chosen
  show();
}
async function reading(b) {
  try {
    const secs = await b.read(b);
    if (b.ctl.signal.aborted) return;
    const kept = files.fit(secs, 190000);
    Object.assign(b, { count: secs.length, kind: secs[0].kind, secs: kept.sections, cut: kept.cut, at: 'wait' });
    planning(); show();
  } catch (e) { fail(b, e); }
}
async function planning() {
  if (builds.some((b) => b.at === 'plan')) return;
  const b = builds.find((x) => x.at === 'wait'); if (!b) return;
  b.at = 'plan'; pace.begin(b.id, 'plan');
  try {
    const plan = await ai.outline(b.secs, b.ctl.signal);
    if (b.ctl.signal.aborted) return;
    const w = { id: 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...plan, files: b.names, cut: b.cut, marks: b.marks, created: Date.now() };
    store.addWorld(w, b.secs); b.w = w.id; b.at = 'ready'; pace.end(b.id, true);
    build(w, 0).catch(() => {});                                // the first lessons; if this fails, the place asks again when it is opened
    const stays = () => S.view === 'making' && S.build === b.id && !b.k && builds.includes(b);
    if (stays()) pace.full(b.id, render).then(() => { if (stays()) A.enter(b.id); }); else show();
  } catch (e) { fail(b, e); } finally { pace.end(b.id); planning(); }
}
const upload = (list) => {
  const fs = [...list].slice(0, 5);
  if (fs.length) create((b) => files.read(fs, (n) => { b.name = n; b.part = fs.findIndex((f) => f.name === n) / fs.length; show(); }), fs.map((f) => f.name));
};
const pasted = () => T('Pasted text', '貼上的文字');
const shown = (f) => (/^(Pasted text|貼上的文字)$/.test(f) ? pasted() : f);
const title = (b) => (b.w && D.worlds[b.w] ? t(D.worlds[b.w].title) : shown(b.names[0] || '') + (b.names.length > 1 ? ` +${b.names.length - 1}` : ''));

// ---------- warming up ----------
// While the AI works, the student looks at the material itself and says what is new. The guides use these marks later.
function warmCards() {
  if (S.view === 'making') { const b = current(); return b?.secs && { secs: b.secs, marks: b.marks, at: b, w: D.worlds[b.w] }; }
  const w = world(), g = region(); return w && g && { secs: sections(w).filter((x) => g.sections.includes(x.id)), marks: (w.marks ||= {}), at: S.warm, w };
}
function mark(known) {
  const c = warmCards(), x = c && cards(c.secs)[c.at.k]; if (!x) return;
  c.marks[x.id] = known; c.at.k += 1; if (c.w) store.saveWorld(c.w); render();
}
const cards = (secs) => { const good = secs.filter((x) => x.text.length > 40); return good.length ? good : secs; };   // title pages have nothing to think about

// ---------- moving around ----------
function go(view, o = {}) {
  S.view = view; S.sheet = null; if (!o.keep) S.note = null;
  S.menu = false;                                                // on a phone the menu closes after a choice
  if ('w' in o) S.w = o.w;
  if ('r' in o) S.r = o.r;
  S.simple = null; S.verdict = null; S.campus = null;
  render(true);
}
async function visit(r) {
  const w = world(), st = R.status(w, r, now());
  if (st === 'locked') { S.note = () => (r === 'final' ? T('Clear every place first. Then the last building opens for the final challenge.', '先完成所有地點，最後一棟大樓才會開放最終挑戰。') : T('Still in the fog. Finish the place before it first.', '這裡還在霧中，請先完成前一個地點。')); render(); return; }
  S.here = placeOf(w, r); S.gain = 0;
  if (r === 'final') { S.r = 'final'; S.study = null; inView(w).forEach((x) => translate(w, x)); go('gate'); return; }
  S.r = r; S.study = null;
  const g = w.regions[r];
  if (!g.built || (missing(w, r) && ai.ready())) {
    const ctl = new AbortController(), mine = (S.warm = { k: 0 }); job = { ctl }; go('preparing');
    try { await build(w, r, ctl.signal); if (missing(w, r)) await Promise.race([translate(w, r), new Promise((_, no) => ctl.signal.addEventListener('abort', () => no({ code: 'cancelled' })))]); } catch (e) { if (S.view !== 'preparing') return; go('map'); if (e.code !== 'cancelled') { S.note = () => trouble(e); render(); } return; } finally { job = null; }
    if (S.view !== 'preparing' || S.r !== r || S.warm !== mine) return;
    if (!mine.k) { await pace.full(w.id + ':' + r, render); if (S.view !== 'preparing' || S.r !== r || S.warm !== mine) return; }
    if (mine.k) { mine.ready = true; if (!failed.has(w.id + ':' + r)) translate(w, r); render(); return; }   // do not pull the student away from a slide
  }
  if (!failed.has(w.id + ':' + r)) translate(w, r);
  go('gate');
}
function study(only) {
  const g = region(), queue = only || R.toLearn(g);
  S.study = { queue: queue.length ? queue : [0, 1, 2], all: !queue.length, phase: 'teach', order: [], wrong: [] };
  S.simple = null; go('study');
}
function ask() {
  const q = region().built.lessons[S.study.queue[0]].check;
  Object.assign(S.study, { phase: 'ask', order: R.orderFor(q), wrong: [], clean: true }); S.looks = 0; render(true);
}
async function fight() {
  const w = world(), r = S.r;
  if (r === 'final') { S.b = R.startFinal(w); go('battle'); return; }
  const g = w.regions[r], p = R.progress(g);
  // After a lost battle the monster comes back with new questions about what was missed.
  if (p.tries && !p.won && ai.ready() && sections(w).length && p.asked !== p.tries) {
    const ctl = new AbortController(); job = { ctl }; pace.begin('fresh', 'fresh'); go('rearming');
    const ideas = p.weak?.length ? p.weak : [0, 1, 2];
    try { p.fresh = await ai.fresh(g, ideas, sections(w), lang(), ctl.signal); p.asked = p.tries; pace.end('fresh', true); store.saveWorld(w); translate(w, r); if (S.view === 'rearming') await pace.full('fresh', render); } catch { /* the first questions still work */ }
    job = null; pace.end('fresh');
    if (S.view !== 'rearming' || S.r !== r) return;
  }
  S.b = R.startBattle(w, r); go('battle');
  if (r + 1 < w.regions.length && !w.regions[r + 1].built && ai.ready() && sections(w).length) build(w, r + 1).catch(() => {});
}
function win(bonus) {
  const w = world(), g = region(), p = R.progress(g), i = placeOf(w, S.r);
  if (!p.won) { p.won = now(); p.last = now(); p.level = 0; earn(R.MERIT.boss, [`Cleared ${PLACES[i].en}: ${g.title.en || g.title.zh}`, `完成${PLACES[i].zh}：${g.title.zh || g.title.en}`]); }
  if (bonus) earn(bonus, ['Explained it in your own words', '用自己的話說明清楚']);
  store.saveWorld(w); S.b = null; S.colour = i; go('won');
}

// ---------- helping classmates ----------
const sharedList = () => Object.entries(D.shared).filter(([id]) => id !== store.myId()).flatMap(([id, d]) => (Array.isArray(d.worlds) ? d.worlds : []).map((w) => ({ by: id, name: d.name, w })));
const isShared = (w) => !!w.origin || (D.shared[store.myId()]?.worlds || []).some((x) => x.id === w.id);
const hintKey = (ref) => `r${ref[0]}${ref[1]}${ref[2]}`;
const hintsFor = (w, ref) => (ref[1] === 'f' ? [] : Object.entries(D.hints).flatMap(([by, d]) => (Array.isArray(d.items) ? d.items : []).filter((x) => x.w === origin(w) && x.q === hintKey(ref)).map((x) => ({ ...x, by, name: d.name }))));
async function shareWorld(w) {
  const mineNow = D.shared[store.myId()]?.worlds || [];
  if (mineNow.some((x) => x.id === w.id)) { store.setShared('shared', { name: D.me.player, worlds: mineNow.filter((x) => x.id !== w.id) }); render(); return; }
  const ctl = new AbortController(); job = { ctl };
  try {
    for (let r = 0; r < w.regions.length; r++) {
      S.sharing = { id: w.id, r, n: w.regions.length }; render();
      await build(w, r, ctl.signal); await translate(w, r);
      if (['en', 'zh'].some((l) => ai.gaps(w.regions[r], l).length)) throw new ai.BadAnswer(); // classmates need both languages
    }
    const copy = { id: w.id, title: w.title, kind: w.kind, regions: w.regions.map((g) => ({ ...g, p: undefined })) };
    store.setShared('shared', { name: D.me.player, worlds: [JSON.parse(JSON.stringify(copy)), ...mineNow].slice(0, 4) });
  } catch (e) { if (e.code !== 'cancelled') S.note = () => trouble(e); }
  S.sharing = null; job = null; render();
}

// ---------- screens ----------
const btn = (act, text, o = {}) => `<button type="button" class="${o.cls || 'main'}" data-act="${act}" ${o.i !== undefined ? `data-i="${esc(o.i)}"` : ''} ${o.off ? 'disabled' : ''} ${o.id ? `id="${o.id}"` : ''}>${esc(text)}</button>`;
const source = (id) => { const s = id && sections(world()).find((x) => x.id === id); return s ? `<button type="button" class="link" data-act="source" data-i="${s.id}">${esc(T('From ', '出自') + label(s))}</button>` : ''; };
const dots = (k) => `<span class="dots" role="img" aria-label="${esc(T(`${k} of 3`, `3 分之 ${k}`))}">${[1, 2, 3].map((i) => `<i class="${i <= k ? 'on' : ''}"></i>`).join('')}</span>`;
const say = (i, html) => `<div class="say">${guide(i)}<div class="bubble"><b>${esc(guideName(i))}</b>${html}</div></div>`;
const note = () => (S.note ? `<p class="note" role="alert">${esc(S.note())}</p>` : '');
const back = () => btn('map', T('Back to the map', '回到地圖'), { cls: 'quiet' });

const ibtn = (act, ic, text, o = {}) => btn(act, text, o).replace('>', '>' + icon(ic));
const abtn = (act, text, o = {}) => btn(act, text, o).replace('</button>', icon('go') + '</button>');
const LOGO = '<svg viewBox="0 0 40 34" aria-hidden="true"><path fill="var(--deep)" d="M2 20Q16 12 20 2Q24 12 38 20Z"/><path fill="#ffd45e" d="M7 22h26v10H7z"/><path fill="#0f4a44" d="M16 32v-5a4 4 0 0 1 8 0v5z"/></svg>';
const roomy = matchMedia('(min-width:1001px)');                  // beside the page on a computer, over it on a phone
const menuOpen = () => (roomy.matches ? D.me.menu !== false : !!S.menu);
roomy.addEventListener('change', () => { if (!typing()) render(); });
const latest = () => D.worlds[S.w] || Object.values(D.worlds).sort((a, b) => b.updated - a.updated)[0];
function header() {
  const open = menuOpen();
  return `<header><button type="button" class="burger" id="burger" data-act="menu" aria-expanded="${open}" aria-controls="side" aria-label="${open ? T('Hide menu', '收起選單') : T('Show menu', '打開選單')}">${icon('menu')}</button>
  <button type="button" class="brand" data-act="home">${LOGO}<span>${T('Knowledge World', '知識世界')}</span></button>
  <nav><button type="button" class="nav merit" data-act="sheet" data-i="merit">${icon('star')}<span>${T('Merit', '積分')}</span> <b>${num(merit())}</b></button>
  <span class="lang" role="group" aria-label="Language 語言"><button type="button" data-act="lang" data-i="en" aria-pressed="${lang() === 'en'}">EN</button><button type="button" data-act="lang" data-i="zh" aria-pressed="${lang() === 'zh'}">中文</button></span>
  <claude-comment></claude-comment><claude-share></claude-share></nav></header>`;
}
function side() {
  const w = latest(), at = ['home', 'about', 'dash'].includes(S.view) ? S.view : 'map';
  const item = (act, ic, text, on, i) => `<button type="button" data-act="${act}" ${i ? `data-i="${i}"` : ''} ${on ? 'aria-current="page"' : ''}>${icon(ic)}<span>${esc(text)}</span></button>`;
  return `<aside id="side" ${menuOpen() ? '' : 'hidden'}><div class="stay"><nav aria-label="${T('Main menu', '主選單')}">${item('home', 'home', T('Home', '首頁'), at === 'home')}${item('dash', 'chart', T('Dashboard', '學習總覽'), at === 'dash')}${w ? item('open', 'map', T('Campus map', '校園地圖'), at === 'map', w.id) : ''}${w ? item('book', 'book', T('Notebook', '筆記本')) : ''}${item('about', 'info', T('About', '關於'), at === 'about')}</nav>
  <div class="foot">${item('sheet', 'tag', T('Campus names', '校園名稱'), 0, 'campus')}${item('menu', 'hide', T('Hide menu', '收起選單'))}</div></div></aside>`;
}

// How far something is, in percent. id: a course being built, a place ('world:number') or 'fresh'.
function percent(id) {
  if (pace.isDone(id)) return 100;
  const b = builds.find((x) => x.id === id);
  if (b) return b.at === 'ready' ? 100 : b.at === 'read' ? 2 + Math.round(8 * (b.part || 0)) : 10 + Math.floor(89 * pace.part(id));
  return S.warm?.ready ? 100 : region()?.built && id !== 'fresh' ? 96 : 1 + Math.floor(98 * pace.part(id));
}
const meter = (id, name) => { const n = percent(id); return `<div class="meter"><p><span>${n === 100 ? T('Ready', '準備完成') : esc(name)}</span><b data-pct="${id}">${n}%</b></p><div class="track" role="progressbar" aria-label="${esc(name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${n}" data-meter="${id}"><i style="width:${n}%"></i></div></div>`; };
// Moves the bars without drawing the whole screen again.
setInterval(() => {
  for (const e of root.querySelectorAll('[data-meter]')) { const n = Math.max(percent(e.dataset.meter), +e.getAttribute('aria-valuenow')); e.setAttribute('aria-valuenow', n); e.firstChild.style.width = n + '%'; }
  for (const e of root.querySelectorAll('[data-pct]')) e.textContent = Math.max(percent(e.dataset.pct), parseInt(e.textContent)) + '%';
}, 500);

// One line for each course that is being built, on every screen except its own.
function buildBar() {
  const list = builds.filter((b) => !(S.view === 'making' && S.build === b.id));
  return list.length ? `<div class="builds" role="status">${list.map((b) => `<div class="is-${b.at}"><span><b>${esc(title(b))}</b> ${b.at === 'ready' ? T('is ready to explore.', '可以開始探索了。') : b.at === 'failed' ? esc(b.why()) : b.at === 'wait' && builds.some((x) => x.at === 'plan') ? T('is next in line.', '正在排隊。') : T('is being built.', '正在建立中。')}</span>${busy(b) ? `<b class="pct" data-pct="${b.id}">${percent(b.id)}%</b>` : ''}${b.at === 'ready' ? btn('enter', T('Enter', '進入'), { cls: 'second', i: b.id }) : b.at === 'failed' ? `${b.again ? btn('retry', T('Try again', '再試一次'), { cls: 'second', i: b.id }) : ''}${btn('drop', T('Dismiss', '關閉'), { cls: 'quiet', i: b.id })}` : btn('watch', T('Warm up', '先暖身'), { cls: 'second', i: b.id })}${busy(b) ? `<div class="track" aria-hidden="true" data-meter="${b.id}" aria-valuenow="${percent(b.id)}"><i style="width:${percent(b.id)}%"></i></div>` : ''}</div>`).join('')}</div>` : '';
}

const CREDIT = '<a class="credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>';
const V = {};
// The picture beside a headline: the campus in an arched window, with a guide and a monster.
const arch = (c, extra = '') => `<div class="arch"><i class="spots"></i><i class="ring"></i><div class="win"><img src="img/${CAMPUSES[c].id}-sun.webp" alt=""><i class="cloud a"></i><i class="cloud b"></i></div>${extra}</div>`;
const footer = () => `<footer><div class="wrap"><button type="button" class="brand" data-act="home">${LOGO.replace('var(--deep)', '#fff')}<span>${T('Knowledge World', '知識世界')}</span></button>
  <p>${T('A student project at Tzu Chi University. Not an official university website.', '慈濟大學學生專題作品，並非學校官方網站。')}</p><p>${T('Campus shapes', '校園外形')} <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a></p></div></footer>`;
const ring = (n, text) => `<div class="pie" style="--n:${Math.round(n * 100)}"><b>${text ?? Math.round(n * 100) + '%'}</b></div>`;
const cleared = (w) => w.regions.filter((g) => R.progress(g).won).length;
V.home = () => {
  const list = Object.values(D.worlds).sort((a, b) => b.updated - a.updated), others = sharedList();
  const how = [['up', T('Upload', '上傳'), T('Slides, notes or a past test, in Chinese or English.', '投影片、筆記或考古題，中英文都可以。')], ['map', T('Explore', '探索'), T('Each topic becomes a place on three real campuses.', '每個主題變成三個真實校區裡的一個地點。')], ['bulb', T('Learn', '學習'), T('A guide teaches three small ideas before any test.', '嚮導先教三個小觀念，再開始測驗。')], ['shield', T('Win', '挑戰'), T('Beat the monster made of a common misunderstanding.', '打敗由常見誤解變成的怪物。')], ['heart', T('Help', '幫助'), T('Leave a hint for classmates and earn merit.', '留下提示幫助同學，獲得積分。')]];
  return `<section class="top"><div class="wrap"><div class="words"><h1>${T('Turn your course files into a campus to explore', '把課程檔案變成可以探索的校園')}</h1><p class="lead">${T('Learn with a guide, face the misunderstandings, and clear the fog from three campuses.', '跟著嚮導學習，面對各種誤解，讓三個校區的霧散開。')}</p>
      <div class="row">${ibtn('sample', 'play', T('Play the sample course', '試玩範例課程'))}${abtn('about', T('See how it teaches', '看看怎麼學習'), { cls: 'ghost' })}</div></div>
    ${arch(2, `<div class="mini"><img src="img/jieren-sun-small.webp" alt=""></div><div class="peek">${monster(0)}</div><div class="chip">${guide(0)}<span>${T('Three small ideas first. Then the monster.', '先學三個小觀念，再挑戰怪物。')}</span></div>`)}</div></section>
  <section class="wrap"><div class="drop lift" id="drop"><div><h2>${T('Upload slides, notes or a past test', '上傳投影片、筆記或考古題')}</h2><ul class="kinds"><li>${icon('slides')}PowerPoint</li><li>${icon('page')}PDF, Word</li><li>${icon('test')}${T('Past tests', '考古題')}</li><li>${icon('paste')}${T('Plain text', '純文字')}</li></ul></div>
      <div class="row"><label class="main file">${icon('up')}${T('Choose files', '選擇檔案')}<input type="file" id="file" multiple accept="${files.ACCEPT}"></label>${ibtn('paste', 'paste', T('Paste text', '貼上文字'), { cls: 'second' })}</div>
      ${S.pasteOpen ? `<div class="paste"><label for="paste">${T('Course text or test questions', '課文或考題')}</label><textarea id="paste" data-form="paste" rows="7">${esc(S.form.paste)}</textarea>${btn('usepaste', T('Build a world from this text', '用這段文字建立世界'))}</div>` : ''}
      <p class="small">${T(`PowerPoint (.pptx), PDF, Word (.docx) or text, up to 5 files, in Chinese or English. The text is read on your device and sent to ${AI()} to build the lessons.`, `支援 PowerPoint（.pptx）、PDF、Word（.docx）與文字檔，最多 5 個，中英文皆可。文字會先在你的裝置上讀取，再送給${AI()}製作課程。`)}${onSite() && ai.ready() ? ` ${T('On this website the AI is the free version of Google Gemini. Google may use what you send to improve its products, so do not upload anything private. Your progress is saved in this browser.', '這個網站使用免費版的 Google Gemini。Google 可能會用你送出的內容來改進產品，所以請不要上傳私人或機密資料。你的進度會存在這個瀏覽器裡。')}` : ''}</p>${note()}
</div></section>
  <section class="wrap"><h2>${T('How it works', '怎麼玩')}</h2><ol class="path">${how.map(([ic, a, b]) => `<li>${icon(ic)}<h3>${a}</h3><p>${b}</p></li>`).join('')}</ol></section>
  ${list.length ? `<section class="wrap"><h2>${T('Your worlds', '你的世界')}</h2><div class="worlds">${list.map((w, k) => {
    const n = cleared(w), sh = isShared(w), sg = S.sharing?.id === w.id;
    return `<article><img src="img/${CAMPUSES[k % 3].id}-sun.webp" alt="" loading="lazy">${ring(R.share(w))}<div><h3>${h(w.title)}</h3><p class="small">${esc(w.sample ? T('Sample course', '範例課程') : w.origin ? T('From a classmate', '來自同學') : (w.files || []).map(shown).join(', '))}</p>
      <p class="count">${icon('flag')}${T(`${n} of ${w.regions.length} places cleared`, `已完成 ${n} / ${w.regions.length} 個地點`)}</p>
      <div class="row">${S.sure === w.id ? btn('delete', T('Yes, delete it', '確定刪除'), { cls: 'second warn', i: w.id }) + btn('keep', T('Keep it', '保留'), { cls: 'quiet' }) : `${abtn('open', n ? T('Continue', '繼續') : T('Enter', '進入'), { i: w.id })}
      ${!w.sample && !w.origin && store.online() ? (sg ? `<span class="small">${T(`Preparing place ${S.sharing.r + 1} of ${S.sharing.n}…`, `正在準備第 ${S.sharing.r + 1} / ${S.sharing.n} 個地點…`)}</span>` : btn('share', sh ? T('Stop sharing', '停止分享') : T('Share', '分享'), { cls: 'quiet', i: w.id, off: !!S.sharing })) : ''}
      <button type="button" class="bin" data-act="sure" data-i="${esc(w.id)}" aria-label="${T('Delete', '刪除')}" title="${T('Delete', '刪除')}">${icon('bin')}</button>`}</div></div></article>`;
  }).join('')}</div>${store.online() ? `<p class="small">${onSite() ? T('Sharing shows the lessons and questions to everyone who opens this website, never your uploaded file. Share only material you are allowed to share.', '分享後，打開這個網站的人都會看到課程和題目，但看不到你上傳的檔案。請只分享你有權分享的內容。') : T('Sharing shows classmates the lessons and questions, never your uploaded file. Share only material you are allowed to share.', '分享後，同學會看到課程和題目，但看不到你上傳的檔案。請只分享你有權分享的內容。')}</p>` : ''}</section>` : ''}
  ${others.length ? `<section class="wrap"><h2>${T('Shared by classmates', '同學分享的世界')}</h2><div class="worlds">${others.map((o, i) => `<article><img src="img/${CAMPUSES[(i + 1) % 3].id}-sun.webp" alt="" loading="lazy"><div><h3>${h(o.w.title)}</h3><p class="count">${icon('heart')}${esc(o.name || T('A classmate', '一位同學'))}</p><div class="row">${ibtn('copy', 'play', T('Play this world', '玩這個世界'), { i })}</div></div></article>`).join('')}</div></section>` : ''}
  <section class="night"><div class="wrap"><div><h2>${T('Meet the misunderstandings', '認識這些誤解')}</h2><p>${T('Every monster is a wrong belief that students really have. Clear explanations make them disappear.', '每隻怪物都是同學真的會有的錯誤想法。解釋得越清楚，它們就消失得越快。')}</p>${abtn('about', T('See how a place teaches you', '看看每個地點怎麼教你'), { cls: 'ghost' })}</div><div class="gang">${[3, 1, 5, 4].map((n) => monster(n)).join('')}</div></div></section>
  <section class="wrap"><h2>${T('Three campuses, one route', '三個校區，一條路線')}</h2><div class="trio">${CAMPUSES.map((c, i) => `<figure><img src="img/${c.id}-sun.webp" alt="" loading="lazy"><figcaption>${icon('map')}<b>${esc(T(c.en, c.zh))}</b>${PLACES.filter((p) => p.campus === i).map((p) => esc(placeName(PLACES.indexOf(p)))).join(T(', ', '、'))}</figcaption></figure>`).join('')}</div></section>`;
};
V.about = () => {
  const steps = [['bulb', T('Learn three small ideas', '學會三個小觀念'), T('A guide explains each idea with an example from daily life. You can ask for another explanation, or see the slide it came from.', '嚮導用生活中的例子說明每個觀念。你可以請他換個方式說，也可以看看它來自哪張投影片。')], ['lock', T('Answer without a hint', '不靠提示答對'), T('The monster stays locked until you can answer a question on every idea by yourself.', '每個觀念都能自己答對一題，才能挑戰怪物。')], ['talk', T('Explain it in your own words', '用自己的話說明'), T('To win, you say why the wrong belief is wrong. This is the step that makes it stay in your mind.', '想要獲勝，就要說明錯誤想法錯在哪裡。這一步最能幫助你記住。')], ['clock', T('Come back before it fades', '在褪色前回來複習'), T('Places fade after 1, 3, 7, 14 and 30 days. Three questions bring them back.', '地點會在 1、3、7、14、30 天後褪色，答對三題就能恢復。')]];
  const gain = [['bulb', R.MERIT.check, T('Learn an idea', '學會一個觀念')], ['flag', R.MERIT.boss, T('Clear a place', '完成一個地點')], ['talk', R.MERIT.clear, T('Explain it clearly', '清楚說明')], ['heart', R.MERIT.helped, T('Help a classmate', '幫助同學')], ['star', R.MERIT.final, T('Win the final challenge', '贏得最終挑戰')]];
  return `<section class="wrap split">${arch(1, `<div class="peek low">${guide(2)}</div>`)}<div><h1>${T('A campus where understanding clears the fog', '用理解讓霧散開的校園')}</h1><p class="lead">${T('Knowledge World turns any course into a place you can walk through. It was made for students who have slides, but need a reason to open them again.', '知識世界把任何課程變成可以走進去的地方，獻給手上有投影片、卻需要一個理由再打開它的同學。')}</p>
    <ul class="ticks"><li>${icon('book')}${T('Teaches before it tests', '先教再考')}</li><li>${icon('talk')}${T('Chinese and English, side by side', '中文與英文隨時切換')}</li><li>${icon('shield')}${T('Classmates never see your files', '同學看不到你的檔案')}</li></ul></div></section>
  <section class="green"><div class="wrap"><h2>${T('How a place teaches you', '每個地點怎麼教你')}</h2><ol class="four">${steps.map(([ic, a, b]) => `<li>${icon(ic)}<h3>${a}</h3><p>${b}</p></li>`).join('')}</ol></div></section>
  <section class="wrap"><h2>${T('Your guides', '你的嚮導')}</h2><div class="faces">${PLACES.slice(0, 6).map((p, i) => `<figure>${guide(i)}<figcaption><b>${esc(guideName(i))}</b>${esc(placeName(i))}</figcaption></figure>`).join('')}</div></section>
  <section class="wrap"><h2>${T('How you earn merit', '如何獲得積分')}</h2><ul class="earns">${gain.map(([ic, n, a]) => `<li>${icon(ic)}<b>+${n}</b>${a}</li>`).join('')}</ul></section>`;
};
V.dash = () => {
  const list = Object.values(D.worlds).sort((a, b) => b.updated - a.updated), all = list.flatMap((w) => w.regions.map((g, r) => ({ w, g, r, p: R.progress(g), st: R.status(w, r, now()) })));
  const ideas = all.reduce((n, x) => n + x.p.know.filter((k) => k >= 2).length, 0), won = all.filter((x) => x.p.won).length, due = all.filter((x) => x.st === 'due'), soon = all.filter((x) => x.st === 'won').map((x) => ({ ...x, left: Math.max(1, Math.ceil((x.p.last - now()) / 864e5 + R.REVIEW_DAYS[Math.min(x.p.level, 4)])) })).sort((a, b) => a.left - b.left).slice(0, Math.max(0, 3 - due.length));
  const tiles = [['star', num(merit()), T('Merit', '積分')], ['bulb', ideas, T('Ideas learned', '學會的觀念')], ['flag', won, T('Places cleared', '完成的地點')], ['heart', thanked(), T('Classmates helped', '幫助過的同學')]];
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(Date.now() - (6 - i) * 864e5); return { d, n: D.me.merit.filter((m) => new Date(m.at).toDateString() === d.toDateString()).reduce((a, m) => a + m.n, 0) }; }), max = Math.max(1, ...days.map((x) => x.n));
  const w = latest(), next = w && w.regions.findIndex((_, r) => ['due', 'open', 'ready'].includes(R.status(w, r, now()))), at = w ? placeOf(w, next < 0 ? 'final' : next) : 0;
  const did = (n) => !!D.me.seen?.[n] || D.me.merit.some((m) => m.n === n);
  const badge = [['flag', T('First place', '第一個地點'), won > 0], ['bulb', T('Ten ideas', '十個觀念'), ideas >= 10], ['talk', T('Clear explainer', '說明高手'), did(R.MERIT.clear)], ['clock', T('On time', '準時複習'), did(R.MERIT.review)], ['heart', T('Helper', '熱心助人'), thanked() > 0], ['star', T('Whole campus', '全校完成'), list.some((x) => x.finalWon)]];
  return `<div class="wrap dash"><div class="hello">${guide(0)}<h1>${D.me.player ? T(`Welcome back, ${esc(D.me.player)}`, `${esc(D.me.player)}，歡迎回來`) : T('Welcome back', '歡迎回來')}</h1>${ibtn('add', 'up', T('Add a course', '新增課程'), { cls: 'second' })}</div>
  <ul class="tiles">${tiles.map(([ic, n, a]) => `<li>${icon(ic)}<b>${n}</b><span>${a}</span></li>`).join('')}</ul>
  <div class="cols">${w ? `<section class="cont"><img src="img/${CAMPUSES[PLACES[at].campus].id}-sun.webp" alt=""><div>${ring(R.share(w))}<div><p>${next < 0 && w.finalWon ? T('You finished this course', '你已完成這門課程') : T('Next stop: ', '下一站：') + esc(placeName(at))}</p><h2>${h(w.title)}</h2>${abtn('open', T('Continue', '繼續'), { i: w.id })}</div></div></section>` : `<section class="box"><h2>${T('No courses yet', '還沒有課程')}</h2><p>${T('Add slides or notes, or start with the sample course. Your progress will appear here.', '加入投影片或筆記，或先試玩範例課程。你的進度會顯示在這裡。')}</p>${ibtn('sample', 'play', T('Play the sample course', '試玩範例課程'))}</section>`}
    <section class="box"><h2>${T('Merit from learning this week', '本週學習積分')}</h2><div class="week" role="img" aria-label="${days.map((x) => x.n).join(', ')}">${days.map((x) => `<div><b>${x.n || ''}</b><i style="height:${Math.round((x.n / max) * 100)}%"></i><span>${x.d.toLocaleDateString(lang() === 'zh' ? 'zh-TW' : 'en', { weekday: 'short' }).replace('週', '')}</span></div>`).join('')}</div></section></div>
  <div class="cols">${!w ? '' : `<section class="box"><h2>${T('Your courses', '你的課程')}</h2><ul class="lines">${list.map((x) => `<li><span><b>${h(x.title)}</b>${T(`${cleared(x)} of ${x.regions.length} places`, `${cleared(x)} / ${x.regions.length} 個地點`)}</span><span class="pins">${x.regions.map((_, r) => `<i class="${R.status(x, r, now())}">${icon(R.status(x, r, now()) === 'locked' ? 'lock' : 'flag')}</i>`).join('')}<i class="${R.status(x, 'final', now())}">${icon('star')}</i></span></li>`).join('')}</ul></section>`}
    <section class="box"><h2>${T('Time to review', '複習時間')}</h2>${due.length + soon.length ? `<ul class="lines">${due.map((x) => `<li>${icon('clock')}<span><b>${h(x.g.title)}</b>${esc(placeName(placeOf(x.w, x.r)))}</span>${btn('due', T('Review', '複習'), { cls: 'second', i: x.w.id + '|' + x.r })}</li>`).join('')}${soon.map((x) => `<li class="soon">${icon('clock')}<span><b>${h(x.g.title)}</b>${esc(placeName(placeOf(x.w, x.r)))}</span><em>${x.left < 2 ? T('tomorrow', '明天') : T(`in ${x.left} days`, `${x.left} 天後`)}</em></li>`).join('')}</ul>` : `<p>${T('Places you clear come back here when it is time to review them.', '你完成的地點，到了該複習的時候會出現在這裡。')}</p>`}</section></div>
  <section class="box"><h2>${T('Badges', '徽章')}</h2><ul class="badges">${badge.map(([ic, a, on]) => `<li class="${on ? 'on' : ''}"><i>${icon(ic)}</i>${a}</li>`).join('')}</ul></section></div>`;
};

const waiting = (title, lines, stop = true) => `<section class="wait">${backdrop(S.here >= 0 && S.view !== 'making' ? PLACES[S.here].campus : 0, 'mist')}<div class="card" role="status"><h1>${esc(title)}</h1>${lines}${stop ? btn('stop', T('Stop', '停止'), { cls: 'quiet' }) : ''}</div></section>`;
// The student's own slides, one at a time.
function warm() {
  const c = warmCards(); if (!c || !c.secs.length) return '';
  const all = cards(c.secs), k = c.at.k, x = all[k], fresh = all.filter((s) => c.marks[s.id] === false).length;
  return `<section class="warm"><h2>${T('Warm up while you wait', '等待時先暖身')}</h2>${x ? `<p>${T('Read this part of your file. Could you explain it to a friend?', '讀讀你檔案裡的這一段。你能解釋給朋友聽嗎？')}</p>
    <article><p class="small">${esc(label(x))} · ${esc(shown(x.file))}<span>${k + 1} / ${all.length}</span></p><pre tabindex="0" aria-label="${esc(label(x))}">${esc(x.text)}</pre></article>
    <div class="row">${btn('know', T('Yes, I know this', '可以，我懂'), { cls: 'second', id: 'know' })}${btn('new', T('Not yet, it is new', '還不行，是新的'), { cls: 'second', id: 'new' })}</div>`
    : `<p>${fresh ? T(`You marked ${fresh} of ${all.length} parts as new. The guides will point them out.`, `你把 ${all.length} 段中的 ${fresh} 段標為新內容，嚮導會特別提醒你。`) : T('You know all of it already. The monsters will check that.', '你全部都懂了，等怪物來考驗你吧。')}</p>${btn('rewarm', T('Look at them again', '再看一次'), { cls: 'quiet' })}`}</section>`;
}
V.making = () => {
  const b = current(), w = b && D.worlds[b.w]; if (!b) { S.view = 'home'; return V.home(); }
  const unit = { slide: T('slides', '張投影片'), page: T('pages', '頁'), part: T('parts', '段') }[b.kind], at = { read: 0, wait: 1, plan: 1, failed: b.secs ? 1 : 0, ready: 2 }[b.at];
  const row = (i, a) => `<li class="${at > i ? 'done' : at === i && b.at !== 'failed' ? 'now' : ''}">${esc(a)}</li>`;
  const top = b.at === 'ready' ? T('Your world is ready', '你的世界準備好了') : b.at === 'failed' ? T('This did not work yet', '這次沒有成功') : T('Building your world', '正在建立你的世界');
  return `<section class="wait making">${backdrop(0, 'mist')}<div class="card"><h1>${top}</h1><p class="small">${esc(b.names.map(shown).join(', '))}</p>${b.at === 'failed' ? '' : meter(b.id, T('Preparing your course', '正在準備課程'))}
    <div role="status"><ol class="steps">${row(0, at ? T(`Read ${b.count} ${unit}`, `已讀取 ${b.count} ${unit}`) : T(`Reading ${shown(b.name)}`, `正在讀取 ${shown(b.name)}`))}${row(1, b.at === 'wait' ? T('Waiting for the course before this one', '等待前一門課程完成') : T('Finding the topics and common misunderstandings', '找出主題與常見誤解'))}</ol>
    ${b.at === 'failed' ? `<p class="note">${esc(b.why())}</p>` : ''}${w ? `<ul class="found">${w.regions.map((g, r) => `<li><b>${h(g.title)}</b> ${esc(placeName(placeOf(w, r)))}</li>`).join('')}</ul>` : ''}</div>
    ${b.at === 'ready' ? btn('enter', T('Enter your world', '進入你的世界'), { i: b.id, id: 'go' }) : b.at === 'failed' ? `<div class="row">${b.again ? btn('retry', T('Try again', '再試一次'), { i: b.id }) : ''}${btn('home', T('Back to the start', '回到首頁'), { cls: 'quiet' })}</div><p class="small">${T('Your text is still here, so you do not need to upload it again.', '你的內容還在，不需要重新上傳。')}</p>`
      : `<p class="small">${T('This can take up to two minutes. You can warm up here, or play another course meanwhile. Keep this tab open.', '最多可能需要兩分鐘。你可以在這裡先暖身，或先玩其他課程，但請不要關閉這個分頁。')}</p><div class="row">${btn('home', T('Do something else', '先做別的事'), { cls: 'second' })}${btn('stop', T('Stop', '停止'), { cls: 'quiet' })}</div>`}</div>${warm()}</section>`;
};
V.preparing = () => `<section class="wait making">${backdrop(PLACES[S.here].campus, 'mist')}<div class="card"><h1>${S.warm?.ready || pace.isDone(S.w + ':' + S.r) ? T('Your lessons are ready', '課程準備好了') : T(`${esc(guideName(S.here))} is preparing your lessons`, `${esc(guideName(S.here))}正在準備課程`)}</h1><p>${h(region().title)}</p>${meter(S.w + ':' + S.r, T('Preparing your lessons', '正在準備課程內容'))}${S.warm?.ready ? btn('gate', T('Start the lessons', '開始上課'), { id: 'go' }) : `<p class="small" role="status">${T('This can take up to a minute.', '最多可能需要一分鐘左右。')}</p>${btn('stop', T('Back to the map', '回到地圖'), { cls: 'quiet' })}`}</div>${warm()}</section>`;
V.rearming = () => waiting(T('The monster is writing new questions', '怪物正在出新題目'), `<p>${T('They focus on what you missed last time.', '這次會針對你上次答錯的地方。')}</p>${meter('fresh', T('Preparing the questions', '正在準備題目'))}`);

const SAY = { locked: ['In the fog', '還在霧中'], open: ['Ready to learn', '可以學習'], ready: ['Monster waiting', '怪物等著你'], won: ['Cleared', '已完成'], due: ['Fading, time to review', '正在褪色，該複習了'] };
V.map = () => {
  const w = world(), stops = [...w.regions.map((_, r) => r), 'final'], st = stops.map((r) => R.status(w, r, now())), states = [];
  stops.forEach((r, k) => { const i = placeOf(w, r); states[i] = { s: S.colour === i ? 'ready' : st[k], topic: r === 'final' ? T('Final challenge', '最終挑戰') : t(w.regions[r].title), say: T(...SAY[st[k]]) }; });
  const due = st.indexOf('due'), k = due >= 0 ? due : st.findIndex((s) => s === 'open' || s === 'ready'), r = stops[k], done = k < 0;
  const at = done ? FINAL : placeOf(w, r);
  // The campus on screen: the one picked, or where something just happened, or where to go next.
  const now_ = S.campus ?? PLACES[S.colour ?? at].campus;
  const tabs = CAMPUSES.map((c, i) => {
    const mine = stops.map((r, j) => [placeOf(w, r), st[j]]).filter(([p]) => PLACES[p].campus === i), n = mine.filter(([, s]) => s === 'won' || s === 'due').length;
    return `<button type="button" data-act="campus" data-i="${i}" aria-pressed="${i === now_}"><img src="${thumb(i, 'mist')}" alt=""><img src="${thumb(i, 'sun')}" alt="" style="opacity:${mine.length ? n / mine.length : 0}"><span><b>${esc(T(c.en, c.zh))}</b>${mine.length ? T(`${n} of ${mine.length} cleared`, `已完成 ${n} / ${mine.length}`) : T('Not on this route', '這次不會經過')}</span>${i !== now_ && PLACES[at].campus === i && !done ? `<i>${T('Next', '下一站')}</i>` : ''}</button>`;
  }).join('');
  return `<nav class="camps" aria-label="${T('Campuses', '校區')}">${tabs}</nav><div class="mapwrap"><div class="mapbox" id="mapbox">${campus(now_, { T, names: D.me.names, states, here: S.here >= 0 ? S.here : at, flowers: thanked() })}</div>${CREDIT}</div>
  <section class="next"><div class="wrap">${note()}${say(done ? 3 : at === FINAL ? 3 : at, done
    ? `<p>${T('You brought the whole campus back. Come back when a place starts to fade, or help a classmate with a hint.', '你讓整個校園都恢復了。有地點開始褪色時再回來，或留下提示幫助同學。')}</p>`
    : `<p>${due >= 0 ? T(`${the(at, 1)} is fading. Three questions will bring it back.`, `${placeName(at)}正在褪色，答對三題就能恢復。`) : r === 'final' ? T(`Every place is clear. All the misunderstandings are gathering at ${the(FINAL)}.`, `所有地點都完成了，各種誤解正聚集在${placeName(FINAL)}。`) : h(w.regions[r].summary)}</p><div class="row">${btn('visit', T(`Go to ${the(at)}`, `前往${placeName(at)}`), { i: r, id: 'go' })}</div>`)}</div></section>
  <section class="wrap"><h1>${h(w.title)}</h1>${w.cut ? `<p class="small">${T('This file is long, so the longest pages were shortened.', '檔案較長，內容最多的頁面已縮短。')}</p>` : ''}<ol class="route">${stops.map((r, j) => {
    const i = placeOf(w, r), g = w.regions[r];
    return `<li class="${st[j]}"><button type="button" data-act="visit" data-i="${r}"><span class="where">${esc(T(CAMPUSES[PLACES[i].campus].en, CAMPUSES[PLACES[i].campus].zh))}<b>${esc(placeName(i))}</b></span><span class="what"><b>${r === 'final' ? T('Final challenge', '最終挑戰') : h(g.title)}</b>${r === 'final' ? T('Questions from every place', '所有地點的題目') : h(g.summary)}</span><span class="st">${esc(T(...SAY[st[j]]))}</span></button></li>`;
  }).join('')}</ol></section>`;
};

V.gate = () => {
  const w = world(), i = S.here;
  if (S.r === 'final') return `<section class="room dark"><div class="wrap duo"><div>${monster(6)}</div><div><h1>${T('The final challenge', '最終挑戰')}</h1><p class="lead">${T('Questions from every place, starting with the ones you missed before.', '題目來自所有地點，從你以前答錯的開始。')}</p><p>${T(`Hit it ${R.FINALE.hits} times. You can miss ${R.FINALE.focus - 1} times.`, `命中 ${R.FINALE.hits} 次就獲勝，最多可以答錯 ${R.FINALE.focus - 1} 次。`)}</p><div class="row">${btn('fight', T('Start', '開始'))}${back()}</div></div></div></section>`;
  const g = region(), p = R.progress(g), left = R.toLearn(g), st = R.status(w, S.r, now()), fresh = g.sections.filter((n) => w.marks?.[n] === false).length;
  const all = g.built.lessons.map((l, k) => `<li>${dots(p.know[k])}<b>${h(l.idea)}</b></li>`).join('');
  return `<section class="room">${untranslated()}<div class="wrap duo"><div>${say(i, st === 'due' ? `<p>${T('Good to see you again. Let us check what stayed in your memory.', '很高興再見到你。來看看你還記得多少。')}</p>` : p.won ? `<p>${T('You already cleared this place. You can study it again any time.', '你已經完成這裡，隨時可以再複習。')}</p>` : left.length === 3 ? `<p>${h(g.summary)}</p><p>${T('We will take three small ideas, one at a time.', '我們會分成三個小觀念，一個一個來。')}</p>` : left.length ? `<p>${T('Some ideas are still shaky. Let us go through them once more.', '有些觀念還不穩，我們再看一次。')}</p>` : `<p>${T('You know all three ideas. Now face the monster.', '三個觀念你都會了，現在去面對怪物吧。')}</p>`)}
    <h1>${h(g.title)}</h1><ul class="ideas">${all}</ul>${fresh && !p.won ? `<p class="small">${T(`While warming up, you marked ${fresh} of the parts behind these lessons as new. Take your time here.`, `暖身時，你把這些課程所依據的 ${fresh} 段內容標為新內容，在這裡可以慢慢來。`)}</p>` : ''}</div>
    <aside class="foe">${monster(S.r)}<h2>${h(g.boss)}</h2><blockquote>${h(g.belief)}</blockquote></aside></div>
    <div class="wrap row">${st === 'due' ? btn('review', T('Start the review', '開始複習')) : left.length ? btn('study', T('Start learning', '開始學習')) : p.won ? btn('study', T('Study again', '再學一次')) : btn('fight', T('Face the monster', '挑戰怪物'))}${left.length && !p.won ? `<span class="small">${T('The monster can be challenged once you know all three ideas.', '學會三個觀念後就能挑戰怪物。')}</span>` : ''}${back()}</div></section>`;
};

// A question with its answers. `s` holds the order, wrong picks and phase.
function quiz(q, s, act) {
  const names = q.type === 'claim' ? [T('That is true', '這是對的'), T('That is false', '這是錯的')] : q.options.map(t), right = s.phase === 'right';
  return `<h2 class="q" id="q" tabindex="-1">${q.type === 'claim' ? `<span class="small">${T('The monster says:', '怪物說：')}</span>${T('“', '「')}${h(q.q)}${T('”', '」')}` : h(q.q)}</h2>
  <div class="opts ${q.type}">${s.order.map((o, k) => { const bad = s.wrong.includes(o), ok = right && R.isRight(q, o); return `<button type="button" data-act="${act}" data-i="${k}" class="${bad ? 'bad' : ok ? 'ok' : ''}" ${bad || right || s.phase === 'lost' ? 'disabled' : ''}>${esc(names[o])}${bad ? `<span>${T('Not this one', '不是這個')}</span>` : ok ? `<span>${T('Right', '答對了')}</span>` : ''}</button>`; }).join('')}</div>`;
}
const feedback = (kind, title, body) => `<div class="fb ${kind}" role="status"><b>${esc(title)}</b>${body}</div>`;

function classHints(w, ref) {
  const all = hintsFor(w, ref), me = store.myId(), mineTo = D.thanks[me]?.to || {};
  return all.filter((x) => x.by !== me).slice(0, 5).map((x) => `<div class="tip"><p>${esc(String(x.text).slice(0, 300))}</p><span class="small">${esc(x.name || T('A classmate', '一位同學'))}</span>${mineTo[x.id] ? `<span class="small">${T('You said thanks', '你已道謝')}</span>` : `<button type="button" class="link" data-act="thank" data-i="${esc(x.id + '|' + x.by)}">${T('This helped me', '這對我有幫助')}</button>`}</div>`).join('');
}
function giveHint(w, ref) {
  if (!store.online() || !isShared(w) || ref[1] === 'f') return '';
  if (hintsFor(w, ref).some((x) => x.by === store.myId())) return `<p class="small">${T('Your hint is here for classmates who get stuck.', '你的提示已留給卡關的同學。')}</p>`;
  return `<div class="give"><label for="hint">${T('Leave a hint for classmates who get stuck. Do not give the answer.', '留一個提示給卡關的同學，不要直接說答案。')}</label><div class="row"><input id="hint" data-form="hint" maxlength="200" value="${esc(S.form.hint)}">${btn('hint', T('Leave the hint', '留下提示'), { cls: 'second' })}</div></div>`;
}

V.study = () => {
  const g = region(), s = S.study, i = s.queue[0], l = g.built.lessons[i], known = 3 - new Set(s.phase === 'right' && s.clean ? s.queue.slice(1) : s.queue).size;
  const top = `<div class="wrap crumbs">${btn('gate', t(g.title), { cls: 'quiet' })}<div class="bar"><i style="width:${Math.max(4, Math.round((known / 3) * 100))}%"></i></div><span class="small">${T(`${known} of 3 ideas`, `${known} / 3 個觀念`)}</span></div>`;
  const teach = `<h1>${h(l.idea)}</h1><p class="lead">${h(l.teach)}</p><p class="ex"><b>${T('For example', '舉例來說')}</b> ${h(l.example)}</p>`;
  if (s.phase === 'teach') return `<section class="room">${top}${untranslated()}<div class="wrap read">${say(S.here, teach)}
    ${S.simple ? feedback('info', T('Another way to see it', '換個方式說明'), `<p>${S.simple.text ? h(S.simple.text) : T('Thinking…', '思考中…')}</p>`) : ''}${note()}
    <div class="row">${btn('ask', T('I am ready for a question', '我準備好答題了'), { id: 'go' })}${ai.ready() ? btn('simpler', T('Explain it another way', '換個方式說明'), { cls: 'second', off: S.simple && !S.simple.text }) : ''}${source(l.section)}</div></div></section>`;
  const q = l.check;
  return `<section class="room">${top}${untranslated()}<div class="wrap read">${quiz(q, s, 'check')}
    ${s.phase === 'hint' ? feedback('hint', T('Think again', '再想一想'), `<p>${h(q.hint)}</p>${classHints(world(), [S.r, 'l', i])}`) : ''}
    ${s.phase === 'right' ? feedback('good', s.clean ? T('Yes. You understood it.', '答對了，你懂了。') : T('Right. We will come back to this one.', '答對了，等一下會再練一次。'), `<p>${h(q.why)}</p>${source(q.section)}`) + giveHint(world(), [S.r, 'l', i]) + `<div class="row">${btn('onward', T('Continue', '繼續'), { id: 'go' })}</div>` : `<details ${S.looks ? 'open' : ''} id="look"><summary>${T('Look at the lesson again', '再看一次課程')}</summary>${teach}</details>`}</div></section>`;
};

const focusRow = (b) => (b.full ? `<div class="focus" role="img" aria-label="${esc(T(`${b.focus} chances left`, `還有 ${b.focus} 次機會`))}">${Array.from({ length: b.full }, (_, i) => `<svg viewBox="0 0 24 24" class="${i < b.focus ? 'on' : ''}"><path d="M12 21C4 20 1 14 2 9c4 0 6 2 7 4C8 8 10 4 12 2c2 2 4 6 3 11c1-2 3-4 7-4c1 5-2 11-10 12z"/></svg>`).join('')}</div>` : '');
V.battle = () => {
  const w = world(), b = S.b, ref = b.queue[0], q = ref && R.find(w, ref), g = b.kind === 'final' ? null : region();
  const scale = (0.62 + 0.38 * (b.hp / b.max) + (b.mood === 'grow' ? 0.08 : 0)).toFixed(2);
  const name = g ? t(g.boss) : T('Every misunderstanding at once', '所有誤解的集合體');
  const stage = b.kind === 'review' ? `<div class="stage calm"><div class="wrap">${say(S.here, `<p>${T(`Answer three without help to bring ${the(S.here)} back. ${b.max - b.hp} so far.`, `不靠提示答對三題，${placeName(S.here)}就會恢復。目前 ${b.max - b.hp} 題。`)}</p>`)}</div></div>`
    : `<div class="stage"><div class="wrap"><div class="vs"><div><h1>${esc(name)}</h1><div class="hp" role="img" aria-label="${esc(T(`Monster strength ${b.hp} of ${b.max}`, `怪物體力 ${b.hp} / ${b.max}`))}">${Array.from({ length: b.max }, (_, i) => `<i class="${i < b.hp ? 'on' : ''}"></i>`).join('')}</div>${focusRow(b)}${g && b.phase === 'ask' && b.hp === b.max ? `<blockquote>${h(g.built.taunt)}</blockquote>` : ''}</div><div class="mon" style="--s:${scale}">${monster(g ? S.r : 6, b.mood)}</div></div></div></div>`;
  let body = '';
  if (b.phase === 'explain') body = explain(g);
  else if (b.phase === 'lost') body = `<h2>${T('Step back and study', '先退一步，再學一次')}</h2><p>${T('The monster is still too strong. These ideas need another look:', '怪物還太強。這些觀念需要再看一次：')}</p><ul class="ideas">${[...new Set(b.missed.map(String))].map((x) => { const [r, i] = x.split(',').map(Number); return `<li><b>${h(w.regions[r].built.lessons[i].idea)}</b> ${b.kind === 'final' ? h(w.regions[r].title) : ''}</li>`; }).join('')}</ul><p>${T('The answer to the last question was: ', '上一題的答案是：')}<b>${esc(q.type === 'claim' ? (q.truth ? T('That is true', '這是對的') : T('That is false', '這是錯的')) : t(q.options[0]))}</b> ${h(q.why)}</p><div class="row">${b.kind === 'final' ? btn('visit', T('Try again', '再試一次'), { i: 'final' }) : btn('restudy', T('Study these ideas', '學習這些觀念'), { id: 'go' })}${back()}</div>`;
  else body = quiz(q, b, 'hit') + (b.phase === 'hint' ? feedback('hint', T('The monster grows. Here is a hint.', '怪物變強了，給你一個提示。'), `<p>${h(q.hint)}</p>${classHints(w, ref)}`) : '')
    + (b.phase === 'right' ? feedback('good', b.clean ? T('Direct hit!', '命中！') : T('Right now. This one will come back.', '這次對了，這題等一下會再出現。'), `<p>${h(q.why)}</p>${source(q.section)}`) + giveHint(w, ref) + `<div class="row">${btn('nextq', T('Continue', '繼續'), { id: 'go' })}</div>` : '');
  return `<section class="fight">${stage}${untranslated()}<div class="wrap read">${body}</div></section>`;
};
function explain(g) {
  const v = S.verdict, canJudge = ai.ready() && !S.noJudge, asking = v?.state === 'asking';
  return `<h2 id="q" tabindex="-1">${T('Finish it with your own words', '用自己的話擊敗牠')}</h2><p>${T('The monster is weak, but it still believes:', '怪物已經很虛弱，但牠還相信：')}</p><blockquote class="belief">${h(g.belief)}</blockquote>
  <label for="answer">${T('Why is that wrong? Explain it as if to a friend. English or Chinese.', '為什麼這是錯的？像跟朋友說明一樣解釋，中英文都可以。')}</label><textarea id="answer" data-form="answer" rows="4">${esc(S.form.answer)}</textarea>
  ${v?.state === 'judged' ? feedback(v.verdict === 'clear' ? 'good' : 'hint', { clear: T('Clear explanation. The monster is gone.', '說明得很清楚，怪物消失了。'), partly: T('You are on the way.', '方向對了。'), not_yet: T('Not yet. Try again.', '還不夠，再試一次。') }[v.verdict], `<p>${h(v.feedback)}</p>`) : ''}
  ${v?.state === 'self' ? feedback('info', T('Compare with this explanation', '和這段說明比較看看'), `<p>${h(g.built.truth)}</p><p>${T('Does your answer give the same reason?', '你的回答有說出同樣的理由嗎？')}</p>`) : ''}
  ${v?.state === 'short' ? feedback('hint', T('Write a full sentence', '請寫出完整的句子'), `<p>${T('Say what really happens, and why the monster is wrong.', '說出實際的情況，以及怪物錯在哪裡。')}</p>`) : ''}${note()}
  <div class="row">${v?.verdict === 'clear' ? btn('win', T('See the campus change', '看看校園的變化'), { i: R.MERIT.clear, id: 'go' })
    : v?.state === 'self' ? btn('win', T('Yes, the same reason', '有，理由相同'), { i: R.MERIT.partly }) + btn('rewrite', T('No, let me rewrite it', '沒有，讓我重寫'), { cls: 'second' })
    : btn('judge', asking ? T('Reading your answer…', '正在閱讀你的回答…') : canJudge ? T('Send my explanation', '送出我的說明') : T('Compare my explanation', '比對我的說明'), { off: asking }) + (v?.verdict === 'partly' ? btn('win', T('Go on with this answer', '用這個回答繼續'), { i: R.MERIT.partly, cls: 'second' }) : '')}</div>`;
}

V.won = () => {
  const g = region(), i = S.here;
  return `<section class="room"><div class="wrap duo"><div><h1>${T(`${the(i, 1)} is bright again`, `${placeName(i)}恢復光彩了`)}</h1>${say(i, `<p>${h(g.built.truth)}</p>`)}<p class="gain">${T('Merit earned here', '在這裡獲得的積分')} <b>+${S.gain}</b></p><p class="small">${T('It will slowly fade. Come back tomorrow for a short review, and it will stay bright for longer each time.', '它會慢慢褪色。明天回來做個短複習，每次複習後都會維持得更久。')}</p><div class="row">${btn('map', T('Back to the map', '回到地圖'), { id: 'go' })}${btn('sheet', T('Read my notebook', '看我的筆記本'), { cls: 'second', i: 'notebook' })}</div></div><aside class="foe gone">${monster(S.r, 'hit')}<h2>${h(g.boss)}</h2><blockquote><s>${h(g.belief)}</s></blockquote></aside></div></section>`;
};
V.reviewed = () => { const p = R.progress(region()), d = R.REVIEW_DAYS[Math.min(p.level, 4)]; return `<section class="room"><div class="wrap read"><h1>${T(`${the(S.here, 1)} is bright again`, `${placeName(S.here)}恢復光彩了`)}</h1><p class="lead">${T(`Next review in ${d} days.`, `${d} 天後再複習。`)}</p><p class="gain">${T('Merit', '積分')} <b>+${S.gain}</b></p><div class="row">${btn('map', T('Back to the map', '回到地圖'), { id: 'go' })}</div></div></section>`; };
V.finished = () => { const w = world(); return `<section class="hero tall">${backdrop(2, 'sun')}<div class="card"><h1>${T('The whole campus is bright', '整個校園都亮起來了')}</h1><p>${T(`You finished ${t(w.title)}: ${w.regions.length} places, ${w.regions.length * 3} ideas.`, `你完成了「${t(w.title)}」：${w.regions.length} 個地點、${w.regions.length * 3} 個觀念。`)}</p><p class="gain">${T('Merit', '積分')} <b>+${S.gain}</b></p><div class="row">${btn('map', T('Back to the map', '回到地圖'), { id: 'go' })}${btn('sheet', T('Read my notebook', '看我的筆記本'), { cls: 'second', i: 'notebook' })}</div></div></section>`; };

// ---------- sheets ----------
const X = {};
X.merit = () => { const n = thanked(); return `<h2>${T('Merit', '積分')}</h2><div class="sum"><div><b>${num(D.me.learn)}</b>${T('from learning', '來自學習')}</div><div><b>${num(n * R.MERIT.helped)}</b>${T('from helping others', '來自幫助同學')}</div></div>
  <h3>${T('How to earn it', '如何獲得')}</h3><ul class="plain">${[[R.MERIT.check, T('Learn an idea: answer its question without a hint', '學會一個觀念：不靠提示答對題目')], [R.MERIT.boss, T('Clear a place', '完成一個地點')], [R.MERIT.clear, T('Explain clearly why a misunderstanding is wrong', '清楚說明誤解為什麼是錯的')], [R.MERIT.review, T('Review a fading place', '複習正在褪色的地點')], [R.MERIT.final, T('Win the final challenge', '贏得最終挑戰')], [R.MERIT.helped, T('A classmate says your hint helped. A flower also grows on your map.', '同學說你的提示有幫助，你的地圖也會開一朵花')]].map(([n, x]) => `<li><b>+${n}</b> ${esc(x)}</li>`).join('')}</ul>
  ${D.me.merit.length ? `<h3>${T('Latest', '最近')}</h3><ul class="plain">${D.me.merit.slice(0, 12).map((m) => `<li><b>+${num(m.n)}</b> ${esc(T(...m.why))}</li>`).join('')}</ul>` : ''}`; };
X.notebook = () => { const w = world(); return `<h2>${T('Notebook', '筆記本')}</h2><p>${T('Everything you have met so far in this world.', '你在這個世界學到的所有內容。')}</p>${w.regions.map((g) => { const p = R.progress(g); return !g.built || !p.know.some(Boolean) ? '' : `<h3>${h(g.title)}</h3>${g.built.lessons.map((l, i) => (p.know[i] ? `<div class="entry">${dots(p.know[i])}<div><b>${h(l.idea)}</b><p>${h(l.teach)}</p>${source(l.section)}</div></div>` : '')).join('')}${p.won ? `<p class="myth"><s>${h(g.belief)}</s><br>${h(g.built.truth)}</p>` : ''}`; }).join('') || `<p>${T('It is empty. Visit your first place.', '目前是空的，先去第一個地點吧。')}</p>`}`; };
X.campus = () => `<h2>${T('Make the campus yours', '打造你的校園')}</h2><p>${T('Building names come from the university\'s site plans. Positions and outlines come from OpenStreetMap; heights, windows, trees and light are estimated. The guides are invented. Rename the guides after your classmates or friends, if they agree.', '建築名稱來自學校的平面圖，位置與外形來自 OpenStreetMap；高度、窗戶、樹木與光線是估計的。嚮導則是虛構人物。你可以改成同學或朋友的名字（請先取得同意）。')}</p>
  <div class="field"><label for="player">${T('Your name in the game. Classmates see it on hints and shared worlds.', '你在遊戲裡的名字。同學會在提示和分享的世界看到。')}</label><input id="player" data-set="player" maxlength="30" value="${esc(D.me.player)}"></div>
  <div class="names">${PLACES.map((p) => { const n = D.me.names[p.id] || {}; return `<fieldset><legend>${esc(T(CAMPUSES[p.campus].en, CAMPUSES[p.campus].zh))}</legend>${[['zh', '中文', p.zh], ['en', 'English', p.en], ['guide', T('Guide', '嚮導'), T(p.guide.en, p.guide.zh)]].filter(([k]) => k !== 'guide' || p.id !== 'mn-daai').map(([k, l, d]) => `<label for="${p.id}-${k}">${l}</label><input id="${p.id}-${k}" data-name="${p.id}|${k}" maxlength="40" placeholder="${esc(d)}" value="${esc(n[k] || '')}">`).join('')}</fieldset>`; }).join('')}</div>
  <h3>${T('For showing the game', '展示用')}</h3><p>${T(`Places fade one day after you clear them. Skip ahead to show a review without waiting. Days skipped: ${D.me.days || 0}.`, `地點完成一天後會開始褪色。可以跳過一天，直接展示複習。已跳過 ${D.me.days || 0} 天。`)}</p><div class="row">${btn('day', T('Skip one day', '跳過一天'), { cls: 'second' })}</div>`;
X.source = () => { const s = sections(world()).find((x) => x.id === S.sheet.id); return s ? `<h2>${esc(label(s))}</h2><p class="small">${esc(s.file)}</p><pre>${esc(s.text)}</pre>` : ''; };

// ---------- drawing ----------
const typing = () => /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && document.activeElement.type !== 'file';
let drawn = '';
function render(moved) {
  const box = document.getElementById('mapbox'), left = box?.scrollLeft, dlg = document.querySelector('dialog'), top = dlg?.scrollTop, focus = document.activeElement?.id;
  document.documentElement.lang = lang() === 'zh' ? 'zh-Hant' : 'en';
  if (!['home', 'making', 'about', 'dash'].includes(S.view) && !world()) S.view = 'home';
  root.innerHTML = `${header()}<div class="shell ${menuOpen() ? '' : 'wide'}">${side()}${S.menu && !roomy.matches ? '<div class="shade" data-act="menu"></div>' : ''}<div class="page">${buildBar()}<main class="v-${S.view}">${V[S.view]()}</main>${['home', 'about', 'dash'].includes(S.view) ? footer() : ''}</div></div>${S.sheet ? `<dialog aria-label="${esc(T('Details', '詳細內容'))}">${btn('close', T('Close', '關閉'), { cls: 'quiet x' })}${X[S.sheet.name]()}</dialog>` : ''}`;
  const d = root.querySelector('dialog');
  if (d) { d.showModal(); d.scrollTop = top || 0; d.addEventListener('cancel', (e) => { e.preventDefault(); S.sheet = null; render(); }); }
  const map = document.getElementById('mapbox');
  if (map) {
    const w = world(), to = document.getElementById('go')?.dataset.i, i = S.colour ?? (to ? placeOf(w, to === 'final' ? to : +to) : S.here >= 0 ? S.here : FINAL), shown = S.campus === undefined || S.campus === null || S.campus === PLACES[i].campus;
    const xs = [...map.querySelectorAll('.sign')].flatMap((b) => [b.offsetLeft - b.offsetWidth / 2, b.offsetLeft + b.offsetWidth / 2]), mid = xs.length ? (Math.min(...xs) + Math.max(...xs)) / 2 : map.scrollWidth / 2;
    const fits = !xs.length || Math.max(...xs) - Math.min(...xs) < map.clientWidth, next = map.querySelector(`.sign[data-place="${i}"]`), focusX = shown && !fits && next ? next.offsetLeft : mid;
    map.scrollLeft = left ?? focusX - map.clientWidth / 2;
    if (S.colour !== undefined && S.colour !== null) {
      const parts = map.querySelectorAll(`[data-place="${S.colour}"]`); S.campus = PLACES[S.colour].campus; S.colour = null;
      requestAnimationFrame(() => requestAnimationFrame(() => parts.forEach((g) => { g.classList.remove('ready'); g.classList.add('won'); })));
    }
  }
  if (moved && drawn !== S.view + S.r) window.scrollTo(0, 0);
  drawn = S.view + S.r;
  if (!d) (moved ? document.getElementById('q') || document.getElementById('go') : focus && document.getElementById(focus))?.focus?.({ preventScroll: true });
}

// Leaving stops what the student was waiting for, but not a course that is being shared.
const leave = (view) => { if (!S.sharing) job?.ctl.abort(); go(view); };
const A = {
  home: () => leave('home'), about: () => leave('about'), dash: () => leave('dash'),
  menu: () => { if (roomy.matches) { D.me.menu = !menuOpen(); store.saveMe(); } else S.menu = !S.menu; render(); document.getElementById('burger').focus({ preventScroll: true }); },
  book: () => { S.w = latest().id; A.sheet('notebook'); },
  add: () => { A.home(); document.getElementById('drop').scrollIntoView({ block: 'center' }); },
  due: (i) => { const k = i.lastIndexOf('|'); S.w = i.slice(0, k); visit(+i.slice(k + 1)); },
  map: () => go('map'), campus: (i) => { S.campus = +i; document.getElementById('mapbox')?.removeAttribute('id'); render(); document.querySelector(`.camps [data-i="${i}"]`)?.focus({ preventScroll: true }); }, gate: () => go('gate'),
  lang: (i) => {
    D.me.lang = i; store.saveMe(); render();
    const w = world(); if (w) { inView(w).forEach((r) => translate(w, r)); render(); }
  },
  retranslate: () => { const w = world(); inView(w).forEach((r) => translate(w, r)); render(); },
  paste: () => { S.pasteOpen = !S.pasteOpen; render(); document.getElementById('paste')?.focus(); },
  usepaste: () => { const x = S.form.paste.trim(); if (x.length < 120) { S.note = () => T('Paste a little more text, at least a few sentences.', '請多貼一些文字，至少幾句話。'); render(); return; } const secs = files.fromText(x).map((s, i) => ({ ...s, id: i + 1, file: pasted() })); if (needAi()) { S.form.paste = ''; S.pasteOpen = false; create(async () => secs, [pasted()]); } },
  sample: () => { if (!D.worlds['sample-git']) { delete D.me.gone['sample-git']; D.worlds['sample-git'] = sampleWorld(); store.saveWorld(D.worlds['sample-git']); } S.here = -1; go('map', { w: 'sample-git', r: null }); },
  open: (i) => { S.here = -1; go('map', { w: i, r: null }); },
  copy: async (i) => { const o = sharedList()[i], id = 'c-' + o.w.id; if (!D.worlds[id]) { let full; try { full = await store.whole(o.by, o.w); } catch (e) { S.note = () => trouble(e); render(); return; } delete D.me.gone[id]; D.worlds[id] = { ...JSON.parse(JSON.stringify(full)), id, origin: o.w.id, files: [], created: Date.now() }; store.saveWorld(D.worlds[id]); } S.here = -1; go('map', { w: id, r: null }); },
  share: (i) => shareWorld(D.worlds[i]),
  sure: (i) => { S.sure = i; render(); }, keep: () => { S.sure = null; render(); },
  delete: (i) => { const s = D.shared[store.myId()]?.worlds; if (s?.some((x) => x.id === i)) store.setShared('shared', { name: D.me.player, worlds: s.filter((x) => x.id !== i) }); store.removeWorld(i); S.sure = null; render(); },
  stop: () => { if (S.view === 'making') { const b = current(); if (b) drop(b); planning(); go('home'); return; } job?.ctl.abort(); job = null; go('map'); },
  watch: (i) => { S.build = i; go('making'); }, know: () => mark(true), new: () => mark(false),
  rewarm: () => { warmCards().at.k = 0; render(); },
  enter: (i) => { const b = builds.find((x) => x.id === i); if (!b) return; drop(b); S.here = -1; go('map', { w: b.w, r: null }); },
  retry: (i) => { const b = builds.find((x) => x.id === i); if (!b) return; b.at = 'wait'; planning(); render(); },
  drop: (i) => { const b = builds.find((x) => x.id === i); if (b) drop(b); render(); },
  place: (i) => { const w = world(), stops = [...w.regions.map((_, r) => r), 'final'], r = stops.find((x) => placeOf(w, x) === +i); if (r !== undefined) visit(r); },
  visit: (i) => visit(i === 'final' ? 'final' : +i),
  study: () => study(), restudy: () => { study(R.toLearn(region())); }, fight: () => fight(), ask: () => ask(),
  review: () => { S.b = R.startReview(world(), S.r); S.gain = 0; go('battle'); },
  check: (k) => {
    const s = S.study, i = s.queue[0], g = region(), q = g.built.lessons[i].check, pick = s.order[k], p = R.progress(g);
    if (R.isRight(q, pick)) { s.phase = 'right'; if (s.clean && p.know[i] < 2) { p.know[i] = 2; const paid = (p.paid ||= []); if (!paid.includes(i)) { paid.push(i); earn(R.MERIT.check, [`Learned: ${g.built.lessons[i].idea.en || t(g.built.lessons[i].idea)}`, `學會了：${g.built.lessons[i].idea.zh || t(g.built.lessons[i].idea)}`]); } } else if (!s.clean) p.know[i] = Math.max(1, Math.min(p.know[i], 1)); } else { s.wrong.push(pick); s.phase = 'hint'; s.clean = false; }
    store.saveWorld(world()); render();
  },
  onward: () => {
    const s = S.study, i = s.queue.shift(); S.form.hint = '';
    if (!s.clean) s.queue.push(i);
    if (!s.queue.length) { go('gate'); return; }
    Object.assign(s, { phase: 'teach', wrong: [], order: [] }); S.simple = null; render(true); window.scrollTo(0, 0);
  },
  simpler: async () => {
    const l = region().built.lessons[S.study.queue[0]], mine = (S.simple = { text: '' }); render();
    try { mine.text = await ai.simpler(l, sections(world()), lang()); } catch (e) { if (S.simple === mine) S.simple = null; S.note = () => trouble(e); }
    if (S.view === 'study') render();
  },
  hit: (k) => { const b = S.b; R.answer(world(), b, b.order[k]); if (b.phase === 'lost') { const g = typeof b.r === 'number' && region(); if (g) R.progress(g).weak = [...new Set(b.missed.map((m) => m[1]))]; R.lose(world(), b); } store.saveWorld(world()); render(); },
  nextq: () => {
    const b = R.next(world(), S.b); S.form.hint = '';
    if (b.phase === 'won' && b.kind === 'final') { const w = world(); if (!w.finalWon) { w.finalWon = now(); earn(R.MERIT.final, [`Finished: ${w.title.en || t(w.title)}`, `完成課程：${w.title.zh || t(w.title)}`]); store.saveWorld(w); } go('finished'); return; }
    if (b.phase === 'won') { const p = R.progress(region()); p.level += 1; p.last = now(); earn(R.MERIT.review, [`Reviewed ${PLACES[S.here].en}`, `複習了${PLACES[S.here].zh}`]); store.saveWorld(world()); S.colour = S.here; go('reviewed'); return; }
    if (b.phase === 'explain') { S.form.answer = ''; S.verdict = null; }
    render(true);
  },
  judge: async () => {
    const a = S.form.answer.trim(), g = region(); S.note = null;
    if (a.replace(/\s/g, '').length < (/[\u3400-\u9fff]/.test(a) ? 8 : 20)) { S.verdict = { state: 'short' }; render(); return; }
    if (!ai.ready() || S.noJudge) { S.verdict = { state: 'self' }; render(); return; }
    S.verdict = { state: 'asking' }; render();
    try { S.verdict = { state: 'judged', ...(await ai.judge(g, a)) }; } catch (e) { S.verdict = { state: 'self' }; if (['not_granted', 'sampling_disabled'].includes(e.code)) S.noJudge = true; }
    if (S.view === 'battle') render();
  },
  rewrite: () => { S.verdict = null; render(); document.getElementById('answer')?.focus(); },
  win: (n) => win(+n),
  sheet: (i) => { S.menu = false; S.sheet = { name: i }; render(); }, source: (i) => { S.sheet = { name: 'source', id: +i }; render(); },
  close: () => { S.sheet = null; render(); },
  day: () => { D.me.days = (D.me.days || 0) + 1; store.saveMe(); render(); },
  hint: () => {
    const text = S.form.hint.trim(); if (text.length < 4) return;
    const w = world(), ref = S.view === 'study' ? [S.r, 'l', S.study.queue[0]] : S.b.queue[0], old = D.hints[store.myId()]?.items || [];
    store.setShared('hints', { name: D.me.player, items: [{ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), w: origin(w), q: hintKey(ref), text: text.slice(0, 200) }, ...old].slice(0, 300) });
    S.form.hint = ''; render();
  },
  thank: (i) => { const [id, by] = i.split('|'), old = D.thanks[store.myId()]?.to || {}; store.setShared('thanks', { to: { ...old, [id]: by } }); render(); },
};
function needAi() {
  if (ai.ready()) return true;
  S.note = () => onSite() ? T('New worlds need the game\'s server, which could not be reached or has no AI key yet. The sample course works without it.', '建立新世界需要遊戲伺服器，但目前無法連上，或尚未設定 AI 金鑰。範例課程不需要伺服器。') : T('Building a world needs Claude, which is not available in this view. Open the page while signed in to claude.ai. The sample course works without it.', '建立世界需要 Claude，但目前無法使用。請登入 claude.ai 後開啟此頁。範例課程不需要 Claude。'); render(); return false;
}

root.addEventListener('click', (e) => { const x = e.target.closest('[data-act]'); if (x && !x.disabled) A[x.dataset.act]?.(x.dataset.i); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && S.menu && !S.sheet && !roomy.matches) A.menu(); });
root.addEventListener('keydown', (e) => { const x = e.target.closest?.('g[data-act]'); if (x && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); A[x.dataset.act](x.dataset.i); } });
root.addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d.form) S.form[d.form] = e.target.value;
  if (d.set) D.me[d.set] = e.target.value;
  if (d.name) { const [p, k] = d.name.split('|'); (D.me.names[p] ||= {})[k] = e.target.value.trim(); }
});
root.addEventListener('change', (e) => {
  if (e.target.id === 'file') { const f = [...e.target.files]; if (f.length && needAi()) upload(f); }
  if (e.target.dataset.set || e.target.dataset.name) store.saveMe();
});
for (const ev of ['dragover', 'dragleave', 'drop']) addEventListener(ev, (e) => { if (S.view !== 'home') return; e.preventDefault(); document.getElementById('drop')?.classList.toggle('over', ev === 'dragover'); if (ev === 'drop' && e.dataTransfer?.files.length && needAi()) upload(e.dataTransfer.files); });

root.addEventListener('focusout', () => { if (late) setTimeout(() => { if (late && !typing()) { late = false; render(); } }, 600); });
if (onSite()) addEventListener('beforeunload', (e) => { if (builds.some(busy)) e.preventDefault(); });

function start(saved) {
  store.loadLocal();
  if (saved?.S && D.worlds[saved.S.w] && !['making', 'preparing', 'rearming'].includes(saved.S.view)) S = { ...S, ...saved.S, sharing: null };
  render(true);
  ai.start().then(() => { if (!typing()) render(); });
  store.connect(() => { if (!typing()) render(); }, (e, where) => console.warn('save', where, e?.code || e)).then((ok) => { if (ok && !typing()) render(); });
}
window.claude?.hot?.snapshot?.(() => ({ S: JSON.parse(JSON.stringify(S)) }));
window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data ?? {});
