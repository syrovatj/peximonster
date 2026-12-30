/*
 * Peximonster service worker — offline play.
 *
 * The whole game is static files (app shell, deck data, card images, sounds),
 * so caching them makes the app fully playable with no connection: on a plane,
 * in the car, anywhere. No build tooling, no Workbox — just the two rules a
 * kids' app needs:
 *
 *   - page loads are network-first, so an update reaches the next visit;
 *   - everything else is cache-first, filled from the network on first use.
 *
 * Bump CACHE when a deploy must invalidate everything (otherwise the hashed
 * asset filenames already force fresh fetches of changed code).
 */
const CACHE = 'peximonster-v1';

self.addEventListener('install', () => {
	self.skipWaiting();
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((keys) =>
				Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
			)
			.then(() => self.clients.claim()),
	);
});

self.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;

	// Third-party requests (Google Fonts) are left to the network; the app
	// has system-font fallbacks and must not depend on them offline.
	const sameOrigin = new URL(request.url).origin === self.location.origin;
	if (!sameOrigin) return;

	if (request.mode === 'navigate') {
		event.respondWith(
			fetch(request)
				.then((response) => {
					const copy = response.clone();
					caches.open(CACHE).then((cache) => cache.put(request, copy));
					return response;
				})
				.catch(() => caches.match(request).then((hit) => hit || caches.match('index.html'))),
		);
		return;
	}

	event.respondWith(
		caches.match(request).then(
			(hit) =>
				hit ||
				fetch(request).then((response) => {
					if (response.ok) {
						const copy = response.clone();
						caches.open(CACHE).then((cache) => cache.put(request, copy));
					}
					return response;
				}),
		),
	);
});