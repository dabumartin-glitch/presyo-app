// Change this number whenever any app file changes, so phones pick up the new version.
const CACHE = 'presyo-5';
const FILES = [
  './index.html', './style.css', './app.js', './backup.js', './browse.js', './core.js', './db.js', './dom.js', './lookup.js',
  './manage.js', './photo.js', './scan.js', './manifest.webmanifest', './icons/180.png', './icons/192.png', './icons/512.png',
];

const saveFiles = () => caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))));

self.addEventListener('install', event => event.waitUntil(saveFiles()));
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('presyo-') && k !== CACHE).map(k => caches.delete(k)))));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const opening = event.request.mode === 'navigate';
  const saved = caches.open(CACHE).then(c => c.match(opening ? 'index.html' : event.request));
  event.respondWith(saved.then(hit => hit ?? fetch(event.request)));
  // Another app on the same address, or the phone itself, may have cleared the files: save them again.
  if (opening) event.waitUntil(saved.then(hit => hit ? undefined : saveFiles()).catch(() => {}));
});
