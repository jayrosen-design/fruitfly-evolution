/* The build fills in the version and the list of files. A new version waits until every open tab has closed. */
const CACHE = `drosophila-${'__VERSION__'}`;
const FILES = [/* __FILES__ */];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))));

self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((n) => n.startsWith('drosophila-') && n !== CACHE).map((n) => caches.delete(n)),
        ),
      ),
  ),
);

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const wanted = e.request.mode === 'navigate' ? './' : e.request;
  // Many servers answer with Vary: Origin, and a module script asks with other headers than the installer did.
  e.respondWith(caches.match(wanted, { ignoreVary: true }).then((hit) => hit ?? fetch(e.request)));
});
