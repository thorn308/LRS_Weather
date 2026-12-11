// Minimal service worker for LRS Weather: cache app shell + CDN assets on first load.
const CACHE = 'lrs-v2';
const ASSETS = [
    './',
    './index.html',
    './styles.css',
    './math-core.js',
    './app.js',
    './manifest.json',
    './apple-touch-icon.png',
    './Icon512.png',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
    'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
];

self.addEventListener('install', e => {
    // allSettled: a failed CDN fetch at install time must not block installation.
    e.waitUntil(
        caches.open(CACHE).then(c => Promise.allSettled(ASSETS.map(a => c.add(a))))
              .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', e => {
    e.waitUntil(
        caches.keys().then(keys =>
            Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', e => {
    const url = new URL(e.request.url);
    // API calls always go to the network.
    if (url.hostname.includes('open-meteo.com') || url.hostname.includes('nominatim.openstreetmap.org')) return;
    // Navigations: network-first so updates land, cache fallback for offline.
    if (e.request.mode === 'navigate') {
        e.respondWith(fetch(e.request).catch(() => caches.match('./index.html')));
        return;
    }
    // Static assets and CDN libs: cache-first, storing same-origin + unpkg responses.
    e.respondWith(
        caches.match(e.request).then(r => r || fetch(e.request).then(res => {
            const copy = res.clone();
            if (res.ok && (url.origin === location.origin || url.hostname === 'unpkg.com')) {
                caches.open(CACHE).then(c => c.put(e.request, copy));
            }
            return res;
        }))
    );
});
