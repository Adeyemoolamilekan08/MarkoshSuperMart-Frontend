// Clean-up worker. Copies of the app installed while the Vite dev server was running
// registered /dev-sw.js, which cached the development page (it loads /src/main.jsx and
// shows a blank window under the production server). When such a copy checks for updates
// it gets this file instead: it clears the old caches, removes itself and reloads the
// window, so the normal service worker (sw.js) takes over.
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.map((key) => caches.delete(key)));
    await self.registration.unregister();
    const windows = await self.clients.matchAll({ type: 'window' });
    windows.forEach((client) => client.navigate(client.url));
  })());
});
