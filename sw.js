/* Hands the gift's files out unscrambled, to a tab in which the password has been typed. It writes nothing down: the key is in its memory, and in the tab for as long as that is open. Without the key it lets everything pass, and what lies here is unreadable. */
importScripts('common.js?dae453c820');
/* In Safari a worker that comes from the site does not come past here with what it fetches; one started from memory does. So the opened page gets this along: its workers
   start from memory, fetch their own script with all it imports, and keep what is said to them until it stands. */
function inWorker(self, real) {
  const all = {}, piece = (at) => all[at] ??= (async () => {
    const r = await fetch(at); if (!r.ok) throw new Error(at + ' ' + r.status); let t = await r.text();
    for (const o of new Set([...t.matchAll(/(?:from|import)\s*"(\.\/[^"]+\.js)"/g)].map((m) => m[1]))) t = t.replaceAll('"' + o + '"', JSON.stringify(await piece(new URL(o, at).href)));
    t = t.replaceAll('import.meta.url', JSON.stringify(at)).replace(/import\("(\.\/[^"]+\.js)"\)/g, (_, o) => 'self.__piece(' + JSON.stringify(new URL(o, at).href) + ').then((u)=>import(u))');
    return URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
  })();
  self.__piece = piece; const said = [], hear = (e) => said.push(e.data); self.addEventListener('message', hear);
  piece(real).then((u) => import(u)).then(() => { self.removeEventListener('message', hear); for (const data of said) self.dispatchEvent(new MessageEvent('message', { data })); }, (e) => setTimeout(() => { throw e; }));
}
function inOpened(start) {
  try { sessionStorage.removeItem('gift.going'); } catch { /* none */ }
  const h = navigator.serviceWorker; h?.addEventListener('message', (e) => { if (e.data === 'key?') { let k = null; try { k = JSON.parse(sessionStorage.getItem('gift.key')); } catch { /* none */ } e.ports[0]?.postMessage(k && { key: Uint8Array.from(k.key), lock: k.lock }); } }); h?.startMessages();
  const Plain = window.Worker; if (!Plain) return;
  window.Worker = class extends Plain { constructor(url, o) { const u = URL.createObjectURL(new Blob(['(' + start + ')(self,' + JSON.stringify(new URL(url, document.baseURI).href) + ')'], { type: 'text/javascript' })); super(u, { ...o, type: 'module' }); setTimeout(() => URL.revokeObjectURL(u), 20000); } };
}
const withWorkers = (b) => enc.encode(dec.decode(b).replace('<head>', () => `<head><script>(${inOpened})(${JSON.stringify(String(inWorker)).replace(/</g, '\\u003c')})</script>`));
self.addEventListener('install', () => self.skipWaiting());
/** The first edition of this lock kept the key on the phone. It is thrown away, and whoever is in by it is asked again. */
const forget = () => new Promise((ok) => { const name = 'gift-lock:' + new URL(HERE).pathname, r = indexedDB.open(name); let was = true; r.onupgradeneeded = () => { was = false; }; r.onerror = () => ok(false); r.onsuccess = () => { r.result.close(); const d = indexedDB.deleteDatabase(name); d.onsuccess = d.onerror = d.onblocked = () => ok(was); }; });
self.addEventListener('activate', (e) => e.waitUntil((async () => { const was = await forget(); await self.clients.claim(); if (was) for (const c of await self.clients.matchAll({ type: 'window' })) if (c.url.startsWith(HERE)) c.navigate(HERE).catch(() => {}); })()));
let has = null, pass = false; const near = new Map();
const take = async ({ key, lock }) => { if (has?.lock.list !== lock.list) { near.clear(); has = { key, lock, files: await listOf(key, lock) }; } return has; };
/** The lock page hands the key over and may then come in, once. Every other visit gets the lock page. */
self.addEventListener('message', (e) => { if (e.data?.key) e.waitUntil(take(e.data).then(() => { pass = true; e.ports[0]?.postMessage('in'); }, () => e.ports[0]?.postMessage('no'))); });
/** A browser lets this helper sleep in between, and it forgets. Then it asks the open tab. */
let asking = null;
const state = () => has ?? (asking ??= (async () => {
  const all = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((c) => c.url.startsWith(HERE));
  const got = await Promise.race([new Promise((ok) => setTimeout(ok, 5000)), ...all.map((c) => new Promise((ok) => { const l = new MessageChannel(); l.port1.onmessage = (e) => e.data && ok(e.data); c.postMessage('key?', [l.port2]); }))]); return got ? take(got) : null;
})().finally(() => { asking = null; }));
const file = (s, path) => { const f = s.files[path]; let p = near.get(path); if (!p) { p = fetched(f.x).then((b) => opened(s.key, b)); p.catch(() => near.delete(path)); } near.delete(path); near.set(path, p); while (near.size > 4) near.delete(near.keys().next().value); return p; };
const answer = async (request, path, first) => {
  if (first) { const may = pass && has && path === 'index.html'; pass = false; if (!may) { has = null; near.clear(); return fetch(request); } }
  const s = await state(); if (!s) return new Response('locked', { status: 404 });
  const f = s.files[path]; if (!f) return new Response('nothing here', { status: 404 });
  let b = await file(s, path); if (path === 'index.html') b = withWorkers(b); const head = { 'content-type': f.type, 'accept-ranges': 'bytes', 'cache-control': first ? 'no-store' : 'private, max-age=31536000, immutable' }, m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!m || (!m[1] && !m[2])) return new Response(b, { headers: { ...head, 'content-length': b.length } });
  const from = m[1] ? +m[1] : Math.max(0, b.length - +m[2]), to = m[1] && m[2] ? Math.min(+m[2], b.length - 1) : b.length - 1; if (from > to) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${b.length}` } });
  return new Response(b.slice(from, to + 1), { status: 206, headers: { ...head, 'content-length': to - from + 1, 'content-range': `bytes ${from}-${to}/${b.length}` } });
};
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(HERE)) return; const path = decodeURIComponent(u.pathname.slice(new URL(HERE).pathname.length)), first = e.request.mode === 'navigate';
  if (/^(x\/|sw\.js|common\.js|page\.js|lock\.json)/.test(path) || (first && u.searchParams.has('lock'))) return;
  e.respondWith(answer(e.request, path || 'index.html', first).catch(() => (first ? fetch(e.request) : Response.error())));
});
