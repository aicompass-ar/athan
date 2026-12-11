/* أذان — service worker: التطبيق يشتغل من غير نت بعد أول فتحة */
const VERSION = 'athan-v1';
const SHELL = [
  './', './index.html', './css/app.css',
  './js/store.js', './js/prayer.js', './js/app.js', './js/quran.js', './js/adhkar.js',
  './data/surahs.json', './data/reciters.json', './data/adhkar.json',
  './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await Promise.all(SHELL.map(u => cache.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== VERSION && k !== 'athan-quran').map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // ملفات التطبيق نفسه: من الكاش الأول وبعدين الشبكة
  if (url.origin === location.origin) {
    e.respondWith((async () => {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res.ok) {
          const cache = await caches.open(VERSION);
          cache.put(req, res.clone()).catch(() => {});
        }
        return res;
      } catch (err) {
        return cached || Response.error();
      }
    })());
    return;
  }

  // سور القرآن: الشبكة الأول (عشان التحميل)، ومن الكاش لو مفيش نت
  e.respondWith((async () => {
    try {
      return await fetch(req);
    } catch (err) {
      const cached = await caches.match(req);
      if (cached) return cached;
      throw err;
    }
  })());
});
