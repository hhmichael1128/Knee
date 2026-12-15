// Knee Rehab Tracker: opens with no signal (the PT clinic, the gym floor).
// The page: the network if it answers within 4 s, so every update shows up; otherwise
// the saved copy, while the download carries on and refreshes the copy for next time.
// The page is the password-locked file, so the saved copy is locked too.
// Icons, manifest and Chart.js: saved on install. Anything else goes straight to the
// network (video thumbnails, fonts, checks).
const VERSION = '2026-12-15b';
const CORE = 'knee-core-' + VERSION;
const PAGE = './index.html';
const APP_FILES = ['./manifest.webmanifest', './apple-touch-icon.png', './icon-192.png',
  './icon-512.png', './icon-maskable-512.png', './favicon-32.png'];
const CDN_FILES = ['https://cdn.jsdelivr.net/npm/chart.js@4.4.3/dist/chart.umd.min.js'];
const WAIT_MS = 4000;

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CORE);
    // one by one: a single missing file must not stop the others (or the install)
    for (const u of [PAGE, ...APP_FILES]) {
      try { const r = await fetch(u); if (r.ok) await c.put(u, r); } catch (err) {}
    }
    for (const u of CDN_FILES) {
      try { const r = await fetch(new Request(u, { mode: 'cors' })); if (r.ok) await c.put(u, r); } catch (err) {}
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keep = await caches.open(CORE);
    for (const k of await caches.keys()) {
      if (!k.startsWith('knee-core-') || k === CORE) continue;
      // carry the newest saved page across a version change, then drop the old cache
      try { const old = await (await caches.open(k)).match(PAGE); if (old && !(await keep.match(PAGE))) await keep.put(PAGE, old); } catch (err) {}
      await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

async function page(e) {
  const c = await caches.open(CORE);
  const net = fetch(e.request).then(async (r) => {
    if (r && r.ok) await c.put(PAGE, r.clone());
    return r;
  });
  const saved = await c.match(PAGE);
  if (!saved) {
    try { return await net; } catch (err) { return Response.error(); }
  }
  let timer;
  const late = new Promise((res) => { timer = setTimeout(() => res(null), WAIT_MS); });
  try {
    const r = await Promise.race([net, late]);
    clearTimeout(timer);
    if (r && r.ok) return r;
  } catch (err) { clearTimeout(timer); }
  e.waitUntil(net.catch(() => {}));   // slow or offline: keep downloading for next time
  return saved;
}

async function asset(req) {
  const c = await caches.open(CORE);
  const hit = await c.match(req.url);
  if (hit) return hit;
  try {
    const r = await fetch(req);
    if (r && r.ok) await c.put(req.url, r.clone());
    return r;
  } catch (err) { return Response.error(); }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') { e.respondWith(page(e)); return; }
  const url = new URL(req.url);
  const here = new URL('./', self.registration.scope).href;
  const known = url.origin === self.location.origin && url.search === '' &&
    APP_FILES.some((f) => new URL(f, here).href === url.href);
  if (known || CDN_FILES.includes(url.href)) e.respondWith(asset(req));
});
