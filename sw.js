const CACHE = 'ntfy-chat-v9';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon.ico',
  './assets/css/base.css',
  './assets/css/layout.css',
  './assets/css/messages.css',
  './assets/css/composer.css',
  './assets/css/ui.css',
  './assets/css/screens.css',
  './assets/css/responsive.css',
  './assets/css/call.css',
  './assets/js/core.js',
  './assets/js/transport.js',
  './assets/js/relay.js',
  './assets/js/persistence.js',
  './assets/js/crypto.js',
  './assets/js/connection.js',
  './assets/js/messages.js',
  './assets/js/audio.js',
  './assets/js/voice.js',
  './assets/js/qr.js',
  './assets/js/main.js',
  './assets/js/app.js',
  './assets/js/call.js',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
  './assets/audio/ringtone.mp3',
  './vendor/qr/qrcode.js',
  './vendor/qr/jsQR.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()).catch(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  let url;
  try { url = new URL(request.url); } catch (_) { return; }
  if (url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(request).then(response => {
      if (response && response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match('./index.html')))
  );
});
