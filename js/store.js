// Saving. Progress is kept in the player's own private space and on this device.
// Shared things (worlds, hints, thanks) are one document per student that only that student can write.
import * as web from './web.js';

const KEY = 'knowledge-world-1';
let db = null, uid = null, queue = {}, onError = () => {};

export const data = {
  me: { player: '', names: {}, lang: '', days: 0, merit: [], learn: 0, gone: {}, updated: 0 },
  worlds: {}, sections: {},            // id -> world, id -> source sections
  shared: {}, hints: {}, thanks: {},   // student id -> document
};
export const myId = () => uid;
export const online = () => !!db && !!uid;

export function loadLocal() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d) { Object.assign(data.me, d.me); data.worlds = d.worlds || {}; data.sections = d.sections || {}; }
  } catch { /* a private window may have no storage */ }
}
function saveLocal() {
  const put = (o) => localStorage.setItem(KEY, JSON.stringify(o));
  try { put({ me: data.me, worlds: data.worlds, sections: data.sections }); } catch { try { put({ me: data.me, worlds: data.worlds, sections: {} }); } catch { /* full or blocked */ } }
}

// One write at a time for each document; the newest version wins.
function push(path, body) {
  if (!online()) return;
  const q = (queue[path] ||= { busy: false, next: undefined });
  q.next = body;
  if (q.busy) return;
  q.busy = true;
  (async () => {
    while (q.next !== undefined) {
      const b = q.next; q.next = undefined;
      try { b === null ? await db.doc(path).delete() : await db.doc(path).set(JSON.parse(JSON.stringify(b))); } catch (e) { onError(e, path); }
    }
    q.busy = false;
  })();
}
const mine = (id) => `data/users/${uid}/${id}`;

export function saveMe() { data.me.updated = Date.now(); saveLocal(); push(mine('me'), data.me); }
export function saveWorld(w) { w.updated = Date.now(); saveLocal(); push(mine('w-' + w.id), w); }
export function addWorld(w, sections) { data.worlds[w.id] = w; data.sections[w.id] = sections; saveWorld(w); push(mine('s-' + w.id), { sections }); }
export function removeWorld(id) {
  delete data.worlds[id]; delete data.sections[id]; data.me.gone[id] = Date.now(); saveMe();
  push(mine('w-' + id), null); push(mine('s-' + id), null);
}
export function setShared(kind, body) { data[kind][uid] = body; push(`${{ shared: 'worlds' }[kind] || kind}/${uid}`, body); }

// On the website, the list of shared courses holds only titles. This fetches one whole course.
export const whole = (by, w) => (w.stub ? web.world(by, w.id) : w);

export async function connect(onChange, onFail) {
  onError = onFail;
  const [d, user] = await Promise.all([web.use('db'), web.use('user')]);
  if (!d || !user) return false;
  const id = await user.id();
  if (!id) return false;
  try {
    const snap = await d.collection(`data/users/${id}`).get();
    db = d; uid = id;
    const remote = Object.fromEntries(snap.docs.map((x) => [x.id, JSON.parse(JSON.stringify(x.data()))]));
    if (remote.me && remote.me.updated > data.me.updated) Object.assign(data.me, remote.me);
    else if (data.me.updated) push(mine('me'), data.me);
    for (const [k, v] of Object.entries(remote)) {
      const wid = k.slice(2);
      if (data.me.gone[wid]) continue;
      if (k.startsWith('w-') && !(data.worlds[wid]?.updated > v.updated)) data.worlds[wid] = v;
      if (k.startsWith('s-')) data.sections[wid] ||= v.sections;
    }
    for (const [wid, w] of Object.entries(data.worlds)) {
      if (!remote['w-' + wid] || remote['w-' + wid].updated < w.updated) push(mine('w-' + wid), w);
      if (!remote['s-' + wid] && data.sections[wid]) push(mine('s-' + wid), { sections: data.sections[wid] });
    }
    saveLocal();
  } catch (e) { onFail(e, 'load'); return false; }
  for (const [name, key] of [['worlds', 'shared'], ['hints', 'hints'], ['thanks', 'thanks']]) {
    d.collection(name).onSnapshot((s) => { data[key] = Object.fromEntries(s.docs.map((x) => [x.id, JSON.parse(JSON.stringify(x.data()))])); onChange(key); }, (e) => onFail(e, name));
  }
  return true;
}
