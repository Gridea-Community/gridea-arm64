const cacheName = 'gridea-editor-shell-v56'
const files = new Set([
  '/', '/category-icons.js', '/choices.js', '/i18n.js', '/translations.js', '/editor.js', '/manage.js', '/article-tools.js', '/markdown-it.js', '/markdown-toolbar.js',
  '/editor.css', '/remixicon.woff2', '/manifest.webmanifest',
  '/icon-192.png', '/icon-512.png', '/icon-maskable-512.png', '/apple-touch-icon.png',
])

async function reloadShell() {
  const cache = await caches.open(cacheName)
  await cache.addAll([...files].map(file => new Request(file, { cache: 'reload' })))
}

self.addEventListener('install', event => {
  event.waitUntil(reloadShell().then(() => self.skipWaiting()))
})

self.addEventListener('message', event => {
  if (event.data !== 'reload-shell' || !event.ports[0]) return
  const port = event.ports[0]
  event.waitUntil(reloadShell().then(() => port.postMessage(true), () => port.postMessage(false)))
})

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('gridea-editor-shell-') && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'GET' || url.origin !== self.location.origin ||
      url.search || !files.has(url.pathname)) return
  event.respondWith(caches.open(cacheName).then(async cache =>
    (await cache.match(url.pathname)) || fetch(event.request)))
})
