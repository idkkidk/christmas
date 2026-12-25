/* The lock page. Usually the helper (sw.js) takes over once the password is right. Where a browser has no such helpers (inside some apps), everything is fetched first and opened in the page. */
const form = document.querySelector('form'), field = form.querySelector('input'), says = form.querySelector('[role=alert]'), button = form.querySelector('button');
const store = { get(n) { try { return JSON.parse(sessionStorage.getItem(n)); } catch { return null; } }, set(n, v) { try { sessionStorage.setItem(n, JSON.stringify(v)); return true; } catch { return false; } }, drop(n) { try { sessionStorage.removeItem(n); } catch { /* none */ } } };
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('too long')), ms))]);
/** `gift.going`: how often in the last seconds it was tried to go in by the helper; twice in vain and it goes without. */
const going = () => { const g = store.get('gift.going'); return g && Date.now() - g.at < 20000 ? g.n : 0; };
const helped = async (key, lock) => {
  const h = navigator.serviceWorker; if (!h || going() >= 2) return false;
  try {
    const r = await h.register('sw.js', { updateViaCache: 'none' }), next = r.installing ?? r.waiting; if (next) await within(new Promise((ok) => { const see = () => next.state === 'activated' && ok(); next.addEventListener('statechange', see); see(); }), 9000);
    const { active } = await within(h.ready, 9000), l = new MessageChannel(), said = new Promise((ok) => { l.port1.onmessage = (e) => ok(e.data); }); active.postMessage({ key, lock }, [l.port2]); if ((await within(said, 9000)) !== 'in' || !store.set('gift.going', { at: Date.now(), n: going() + 1 })) return false;
    location.replace(HERE); return true;
  } catch { return false; }
};
/** Everything at once, for browsers without helpers: each name in a script or style is exchanged for the opened file. */
const inPage = async (key, lock) => {
  const files = await listOf(key, lock), names = Object.keys(files), all = names.reduce((s, n) => s + files[n].size, 0), got = {}, url = {}; let sum = 0; const queue = [...names];
  await Promise.all([1, 2, 3, 4, 5].map(async () => { while (queue.length) { const n = queue.shift(); got[n] = await opened(key, await fetched(files[n].x)); sum += files[n].size; says.textContent = Math.floor((sum / all) * 100) + '%'; } }));
  const last = (n) => n.split('/').pop(), text = (n) => /\.(js|css|html)$/.test(n), blob = (n, body) => (url[n] = URL.createObjectURL(new Blob([body], { type: files[n].type })));
  for (const n of names) if (!text(n)) blob(n, got[n]);
  const write = (n) => { let t = dec.decode(got[n]); for (const o of names) { if (o === n || !t.includes(last(o))) continue; if (!url[o]) { if (o === 'index.html') continue; write(o); } const q = JSON.stringify(url[o]); t = t.replaceAll(`new URL("${last(o)}",import.meta.url)`, `new URL(${q})`).replaceAll(`"./${last(o)}"`, q).replaceAll(`"./assets/${last(o)}"`, q).replaceAll(`url(./${last(o)})`, `url(${q})`); } if (n === 'index.html') return t; blob(n, t); };
  const page = write('index.html'); document.open(); document.write(page); document.close();
};
const go = async (key, lock) => { if (!(await helped(key, lock))) await inPage(key, lock); };
const busy = (on) => { button.disabled = on; button.style.opacity = on ? 0.5 : 1; };
form.addEventListener('submit', async (e) => {
  e.preventDefault(); if (button.disabled) return; busy(true); says.textContent = '';
  try {
    const lock = await lockNow(), key = await keyOf(field.value, lock);
    try { await listOf(key, lock); } catch (x) { if (x?.name !== 'OperationError') throw x; says.textContent = form.dataset.wrong; field.select(); busy(false); return; }
    store.drop('gift.going'); store.set('gift.key', { key: [...key], lock }); await go(key, lock);
  } catch { says.textContent = form.dataset.line; busy(false); }
});
// Only a page that is loaded again in the same tab goes on by itself. Whoever closed it and comes back is asked, also when the phone brings the old tab back.
(async () => {
  const k = store.get('gift.key'), again = performance.getEntriesByType('navigation')[0]?.type === 'reload' || going() > 0;
  if (k && again) { busy(true); try { const lock = await lockNow(); if (lock.salt === k.lock.salt) { const key = Uint8Array.from(k.key); store.set('gift.key', { key: k.key, lock }); await go(key, lock); return; } } catch { /* type it */ } }
  store.drop('gift.key'); store.drop('gift.going'); busy(false); form.style.visibility = ''; field.focus();
})();
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
