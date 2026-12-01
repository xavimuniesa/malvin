// Service worker de Mediterrània: l'app funciona sense connexió.
// - Fitxers propis: primer la xarxa (per rebre actualitzacions), si no, la còpia desada.
// - API externes (temps, mar, festius, ubicació): primer la xarxa, si no, l'última resposta desada.
const VERSION = 'mediterrania-v25';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== VERSION + '-api').map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// la memòria de respostes externes no creix sense límit (cada lloc i cada dia fan URL noves)
const API_MAX = 80;
function trim(cache) {
  return cache.keys().then(keys => keys.length > API_MAX ? Promise.all(keys.slice(0, keys.length - API_MAX).map(k => cache.delete(k))) : null);
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === self.location.origin;
  const bucket = own ? VERSION : VERSION + '-api';
  // àudio en directe i podcasts: directament de la xarxa
  if (!own && (req.destination === 'audio' || /\.(mp3|m3u8|aac|ts)(\?|$)/i.test(url.pathname) || /radio-browser|streamtheworld|icecast|omny/.test(url.hostname))) return;

  // Fitxers propis: sempre es revalida amb el servidor (sense la memòria cau HTTP
  // de GitHub Pages, que pot servir una versió antiga durant 10 minuts)
  event.respondWith(
    fetch(own ? new Request(req, { cache: 'no-cache' }) : req)
      .then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(bucket).then(c => c.put(req, copy).then(() => own ? null : trim(c)));
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || (own && req.mode === 'navigate' ? caches.match('index.html') : Response.error())))
  );
});
