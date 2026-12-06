/* Primeira Casa: funciona sem internet e sempre busca a versão mais nova quando há conexão */
const CACHE = 'primeira-casa-v1';
const SCOPE = self.registration.scope;
const CORE = ['', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'].map(f => SCOPE + f);

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {}));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

const wait = (ms, v) => new Promise(r => setTimeout(() => r(v), ms));

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);

  // fontes e leitor de PDF: usa a cópia guardada e atualiza por trás
  if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com' || (u.hostname === 'cdnjs.cloudflare.com' && u.pathname.startsWith('/ajax/libs/pdf.js/'))) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(r);
      const net = fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit || Response.error());
      return hit || net;
    }));
    return;
  }
  if (u.origin !== location.origin || !u.href.startsWith(SCOPE)) return;

  // arquivos do app: primeiro a internet (versão mais nova), sem internet a cópia guardada
  const page = r.mode === 'navigate' || u.pathname === new URL(SCOPE).pathname || u.pathname.endsWith('/index.html');
  const key = page ? SCOPE : u.origin + u.pathname;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const net = fetch(page ? SCOPE : u.origin + u.pathname + u.search, { cache: 'no-cache', credentials: 'same-origin' })
      .then(res => { if (res.ok) c.put(key, res.clone()); return res; });
    const hit = await c.match(key);
    if (!hit) return net.catch(() => Response.error());
    return Promise.race([net.then(res => res.ok ? res : hit, () => hit), wait(4000, hit)]);
  })());
});
