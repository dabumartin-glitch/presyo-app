// Change this number whenever any app file changes, so phones pick up the new version.
const CACHE = 'presyo-14';
// The large background removal files are saved on first use. Change this number only when they change.
const CUTOUT = 'presyo-cutout-1';
const FILES = [
  './index.html', './style.css', './app.js', './backup.js', './browse.js', './core.js', './crop-math.js', './crop.js', './cutout.js', './db.js', './dom.js', './keyboard.js', './kuwenta.js', './lookup.js',
  './manage.js', './nav.js', './photo.js', './scan.js', './tally.js', './manifest.webmanifest', './icons/180.png', './icons/192.png', './icons/512.png',
];

const saveFiles = () => caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))));

self.addEventListener('install', event => event.waitUntil(saveFiles()));
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k.startsWith('presyo-') && k !== CACHE && k !== CUTOUT).map(k => caches.delete(k)))));
});
async function cutoutFile(request) {
  const cache = await caches.open(CUTOUT);
  const saved = await cache.match(request);
  if (saved) return saved;
  const answer = await fetch(request);
  // A full phone must not stop the file from being used this once.
  if (answer.status === 200) await cache.put(request, answer.clone()).catch(() => {});
  return answer;
}

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  if (event.request.url.startsWith(new URL('cutout/', self.location).href)) {
    event.respondWith(cutoutFile(event.request));
    return;
  }
  const opening = event.request.mode === 'navigate';
  const saved = caches.open(CACHE).then(c => c.match(opening ? 'index.html' : event.request));
  event.respondWith(saved.then(hit => hit ?? fetch(event.request)));
  // Another app on the same address, or the phone itself, may have cleared the files: save them again.
  if (opening) event.waitUntil(saved.then(hit => hit ? undefined : saveFiles()).catch(() => {}));
});
