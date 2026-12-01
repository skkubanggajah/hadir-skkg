/* sw.js — SKKG eHadir. Simpan cangkerang aplikasi untuk buka pantas & luar talian.
 * Rekod kehadiran SENTIASA memerlukan internet (masa & lokasi disahkan pelayan): permintaan ke
 * script.google.com tidak disentuh oleh service worker ini.
 * Naikkan VERSI setiap kali fail aplikasi dikemas kini supaya telefon mengambil versi baharu. */
const VERSI = 'hadir-skkg-1.8.1';
const CANGKERANG = [
  './', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/config.js', 'js/demo.js', 'js/app.js',
  'icons/crest.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-192.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png', 'icons/favicon-32.png',
  'fonts/inter-latin-400-normal.woff2', 'fonts/inter-latin-500-normal.woff2', 'fonts/inter-latin-600-normal.woff2', 'fonts/inter-latin-700-normal.woff2',
  'fonts/amiri-salam.woff2', 'fonts/poppins-latin-500-normal.woff2', 'fonts/poppins-latin-600-normal.woff2', 'fonts/poppins-latin-700-normal.woff2'
];

self.addEventListener('install', e => {
  // cache:'reload' — ambil terus dari pelayan, bukan cache HTTP pelayar (GitHub Pages simpan 10 minit),
  // supaya versi baharu tidak tersimpan dengan fail lama.
  e.waitUntil(caches.open(VERSI).then(c => c.addAll(CANGKERANG.map(u => new Request(u, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;          // API & sumber luar: terus ke rangkaian
  if (req.mode === 'navigate') {                             // halaman: rangkaian dahulu, sandaran cache
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(VERSI).then(x => x.put('index.html', c)); return r; })
      .catch(() => caches.match('index.html')));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(hit => hit || fetch(req).then(r => {
    if (r.ok && r.type === 'basic') { const c = r.clone(); caches.open(VERSI).then(x => x.put(req, c)); }
    return r;
  })));
});
