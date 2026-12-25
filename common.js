/* Shared by the lock page and its helper (sw.js). Every file of the gift lies here scrambled (AES-GCM); the password is nowhere, and what it opens is kept only as long as the tab is open. */
const enc = new TextEncoder(), dec = new TextDecoder(), HERE = new URL('./', self.location.href).href;
const plain = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const unhex = (s) => Uint8Array.from(s.match(/../g), (x) => parseInt(x, 16));
/** The key that a password gives. Slow on purpose: whoever wants to try many has to wait each time. */
const keyOf = async (password, lock) => {
  const p = await crypto.subtle.importKey('raw', enc.encode(plain(password)), 'PBKDF2', false, ['deriveBits']);
  const m = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(lock.salt), iterations: lock.rounds }, p, 256);
  const h = await crypto.subtle.importKey('raw', m, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', h, enc.encode('files'))); // plain bytes, to be handed on
};
const fetched = async (name) => { for (let i = 0; ; i++) { try { const r = await fetch(HERE + 'x/' + name); if (!r.ok) throw new Error(name + ' ' + r.status); return new Uint8Array(await r.arrayBuffer()); } catch (e) { if (i > 2) throw e; await new Promise((ok) => setTimeout(ok, 500 * (i + 1))); } } };
const opened = async (key, bytes) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12) }, await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['decrypt']), bytes.subarray(12)));
const lockNow = async () => { const r = await fetch(HERE + 'lock.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('lock ' + r.status); return r.json(); };
const listOf = async (key, lock) => JSON.parse(dec.decode(await opened(key, await fetched(lock.list))));
