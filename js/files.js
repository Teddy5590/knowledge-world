// Turns an uploaded file into numbered sections of text. Everything here runs on the student's own device.
const JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
const PDFWORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

export const ACCEPT = '.pptx,.pdf,.docx,.txt,.md';
export const MAX_MB = 40;
export class FileProblem extends Error { constructor(code, name) { super(code); this.code = code; this.fileName = name; } }

const loaded = {};
const script = (src) => (loaded[src] ||= new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; no(new FileProblem('library')); };
  document.head.append(s);
}));
const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
const all = (node, name) => [...node.getElementsByTagNameNS('*', name)];
const tidy = (s) => s.replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').replace(/[ \t\u00a0]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
// One line per paragraph; covers ordinary text, tables and equations.
const lines = (root) => all(root, 'p').map((p) => all(p, 't').map((t) => t.textContent).join('')).filter((s) => s.trim());

async function unzip(file) {
  await script(JSZIP);
  try { return await window.JSZip.loadAsync(await file.arrayBuffer()); } catch { throw new FileProblem('damaged', file.name); }
}
const rels = async (zip, path) => {
  const f = zip.file(path.replace(/([^/]+)$/, '_rels/$1.rels'));
  if (!f) return [];
  const base = path.split('/').slice(0, -1);
  return all(xml(await f.async('text')), 'Relationship').map((r) => {
    const target = r.getAttribute('Target') || '', parts = target.startsWith('/') ? [] : [...base];
    for (const s of target.split('/')) s === '..' ? parts.pop() : s && s !== '.' && parts.push(s);
    return { id: r.getAttribute('Id'), type: (r.getAttribute('Type') || '').split('/').pop(), path: parts.join('/') };
  });
};

async function pptx(file) {
  const zip = await unzip(file), main = zip.file('ppt/presentation.xml');
  if (!main) throw new FileProblem('damaged', file.name);
  const links = await rels(zip, 'ppt/presentation.xml'), out = [];
  const ids = all(xml(await main.async('text')), 'sldId').map((s) => s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id'));
  for (const id of ids) {
    const path = links.find((l) => l.id === id)?.path, f = path && zip.file(path);
    if (!f) continue;
    const doc = xml(await f.async('text')), text = lines(doc);
    for (const l of await rels(zip, path)) {
      const extra = (l.type === 'notesSlide' || l.type === 'diagramData') && zip.file(l.path);
      if (!extra) continue;
      const more = lines(xml(await extra.async('text'))).filter((s) => !/^\d+$/.test(s.trim()));
      if (more.length) text.push(...(l.type === 'notesSlide' ? ['Speaker notes: ' + more.join('\n')] : more));
    }
    out.push({ kind: 'slide', n: out.length + 1, text: tidy(text.join('\n')) });
  }
  return out;
}

async function pdf(file) {
  await script(PDFJS);
  const lib = window.pdfjsLib;
  lib.GlobalWorkerOptions.workerSrc = PDFWORKER;
  // Older Chinese PDFs need character tables. They ship with this page, because it may not fetch from other sites.
  class Tables {
    async fetch({ name }) {
      loaded.tables ||= fetch('vendor/cmaps.json').then((r) => r.json());
      const data = (await loaded.tables)[name];
      if (!data) throw new Error('no table ' + name);
      return { cMapData: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), compressionType: 1 };
    }
  }
  let doc;
  try {
    doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), CMapReaderFactory: Tables, cMapUrl: 'x/', cMapPacked: true, useWorkerFetch: false, isEvalSupported: false, disableFontFace: true }).promise;
  } catch (e) { throw new FileProblem(e?.name === 'PasswordException' ? 'password' : 'damaged', file.name); }
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n), { items } = await page.getTextContent();
    out.push({ kind: 'page', n, text: tidy(items.map((i) => (i.str || '') + (i.hasEOL ? '\n' : '')).join('')) });
    page.cleanup();
  }
  doc.destroy();
  return out;
}

// Long text without pages is cut at headings or paragraphs into parts of about 1,200 characters.
function parts(paragraphs) {
  const out = []; let cur = '';
  const push = () => { if (cur.trim()) out.push({ kind: 'part', n: out.length + 1, text: tidy(cur) }); cur = ''; };
  for (const { text, head } of paragraphs) {
    if (cur && ((head && cur.length > 200) || cur.length + text.length > 1300)) push();
    for (let i = 0; i < text.length; i += 2000) { cur += text.slice(i, i + 2000) + '\n'; if (text.length > i + 2000) push(); }
  }
  push();
  return out;
}
async function docx(file) {
  const zip = await unzip(file), f = zip.file('word/document.xml');
  if (!f) throw new FileProblem('damaged', file.name);
  return parts(all(xml(await f.async('text')), 'p').map((p) => ({
    text: all(p, 't').map((t) => t.textContent).join(''),
    head: /^(heading|title|\d$)/i.test(all(p, 'pStyle')[0]?.getAttribute('w:val') || ''),
  })).filter((p) => p.text.trim()));
}
export const fromText = (text) => parts(text.replace(/\r/g, '').split(/\n+/).filter((s) => s.trim()).map((s) => ({ text: s, head: /^#{1,4} /.test(s) })));
async function plain(file) {
  const buf = await file.arrayBuffer();
  try { return fromText(new TextDecoder('utf-8', { fatal: true }).decode(buf)); } catch { return fromText(new TextDecoder('big5').decode(buf)); }
}

// Footers and course names repeated on most slides carry no meaning, so they are dropped.
function dropRepeats(sections) {
  if (sections.length < 5) return sections;
  const seen = {};
  for (const s of sections) for (const l of new Set(s.text.split('\n'))) seen[l] = (seen[l] || 0) + 1;
  return sections.map((s) => ({ ...s, text: s.text.split('\n').filter((l) => seen[l] <= sections.length * 0.6 && !/^\d{1,3}$/.test(l)).join('\n') }));
}

export async function read(files, onStep = () => {}) {
  const out = [];
  for (const file of files) {
    const ext = (file.name.match(/\.([^.]+)$/)?.[1] || '').toLowerCase();
    if (file.size > MAX_MB * 1048576) throw new FileProblem('big', file.name);
    if (['ppt', 'doc'].includes(ext)) throw new FileProblem('old', file.name);
    const reader = { pptx, pdf, docx, txt: plain, md: plain }[ext];
    if (!reader) throw new FileProblem('type', file.name);
    onStep(file.name);
    const got = dropRepeats(await reader(file)).filter((s) => s.text);
    if (got.reduce((n, s) => n + s.text.length, 0) < 120) throw new FileProblem('empty', file.name);
    out.push(...got.map((s) => ({ ...s, file: file.name })));
  }
  return out.map((s, i) => ({ ...s, id: i + 1 }));
}

export { fit } from './prompts.js';
