// Change this number whenever any app file changes, so phones pick up the new version.
const CACHE = 'presyo-2';
const FILES = [
  './index.html', './style.css', './app.js', './backup.js', './browse.js', './core.js', './db.js', './dom.js',
  './manage.js', './photo.js', './manifest.webmanifest', './icons/180.png', './icons/192.png', './icons/512.png',
];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('presyo-') && k !== CACHE).map(k => caches.delete(k)))));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const wanted = event.request.mode === 'navigate' ? 'index.html' : event.request;
  event.respondWith(caches.open(CACHE).then(c => c.match(wanted)).then(hit => hit ?? fetch(event.request)));
});
