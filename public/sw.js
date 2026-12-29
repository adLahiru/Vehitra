const cacheName = "vehitra-v1";
self.addEventListener("install", (event) =>
	event.waitUntil(
		caches
			.open(cacheName)
			.then((c) =>
				c.addAll([
					"/",
					"/drive.svg",
					"/192.png",
					"/512.png",
					"/manifest.webmanifest",
				]),
			),
	),
);
self.addEventListener("message", (event) => {
	if (event.data === "activate") self.skipWaiting();
});
self.addEventListener("activate", (event) =>
	event.waitUntil(
		(async () => {
			for (const key of await caches.keys())
				if (key.startsWith("vehitra-") && key !== cacheName)
					await caches.delete(key);
			await self.clients.claim();
		})(),
	),
);
self.addEventListener("fetch", (event) => {
	const url = new URL(event.request.url);
	if (event.request.method !== "GET" || url.origin !== location.origin) return;
	const shell =
		event.request.mode === "navigate" && url.pathname === "/" && !url.search;
	if (
		!shell &&
		!url.pathname.startsWith("/_next/static/") &&
		!["/drive.svg", "/192.png", "/512.png", "/manifest.webmanifest"].includes(
			url.pathname,
		)
	)
		return;
	event.respondWith(
		(async () => {
			const cache = await caches.open(cacheName);
			const copy = await cache.match(event.request);
			if (copy && !shell) return copy;
			try {
				const result = await fetch(event.request);
				if (result.ok && !result.redirected)
					await cache.put(event.request, result.clone());
				return result;
			} catch {
				return copy || Response.error();
			}
		})(),
	);
});
