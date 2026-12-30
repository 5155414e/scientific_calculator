/* The generated cache ID changes whenever a bundled app asset is updated. */
const CACHE_NAME = 'fx570ex-plus-22882d2d65ea1208';
const scope = new URL(self.registration.scope);
const bundle = [
  ['./', 'text/html'],
  ['./pwa.js', 'javascript'],
  ['./curves.js', 'javascript'],
  ['./graph.js', 'javascript'],
  ['./graph.css', 'text/css'],
  ['./manifest.webmanifest', 'json'],
  ['./icons/icon-192.png', 'image/png'],
  ['./icons/icon-512.png', 'image/png'],
  ['./icons/apple-touch-icon.png', 'image/png'],
].map(([path, type]) => ({url: new URL(path, scope).href, type}));
const shell = bundle[0].url;

async function valid(response, asset) {
  if (!response || !response.ok || response.redirected ||
      !response.headers.get('content-type')?.toLowerCase().includes(asset.type))
    return false;
  // Do not mistake an authentication gateway or an HTML error page for the app.
  if (asset.url === shell) {
    const html = await response.clone().text();
    return html.includes('id="calcShell"') && html.includes('id="offline-status"');
  }
  return true;
}
async function download(asset) {
  const response = await fetch(new Request(asset.url, {
    cache: 'reload', credentials: 'same-origin', redirect: 'error'
  }));
  if (!await valid(response, asset)) throw new Error('Missing app asset: ' + asset.url);
  return response;
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // Verify the entire new bundle before replacing a previously working one.
    const responses = await Promise.all(bundle.map(download));
    const cache = await caches.open(CACHE_NAME);
    try {
      await Promise.all(bundle.map((asset, i) => cache.put(asset.url, responses[i])));
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys())
      .filter(name => name.startsWith('fx570ex-plus-') && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;
  // Only serve the calculator itself and its declared static assets from cache.
  const appNavigation = request.mode === 'navigate' &&
    (url.pathname === scope.pathname || url.pathname === new URL('./index.html', scope).pathname);
  const asset = appNavigation ? bundle[0] : bundle.find(entry => entry.url === url.href);
  if (!asset) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(asset.url);
    if (cached) return cached;
    try {
      const response = await download(asset);
      await cache.put(asset.url, response.clone());
      return response;
    } catch {
      if (appNavigation) return new Response(
        'Offline files are unavailable. Connect to the internet and reopen the calculator.',
        {status: 503, headers: {'Content-Type': 'text/plain; charset=utf-8'}}
      );
      return Response.error();
    }
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type !== 'CHECK_OFFLINE_READY' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const ready = (await Promise.all(bundle.map(asset => cache.match(asset.url)))).every(Boolean);
    event.ports[0].postMessage({ready});
  })());
});
