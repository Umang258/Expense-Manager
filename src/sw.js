// Service worker: keeps a copy of the app's own files, so it opens without internet.
// The build fills in the two values below (see vite.config.js). Data from /api is
// never handled here. The app stores that itself, separately for each user.
const FILES = self.__FILES__
const INDEX_HTML = self.__INDEX_HTML__
const CACHE = `app-${self.__VERSION__}`
const OCR_CACHE = `ocr-${self.__OCR_VERSION__}` // the text reader, kept after its first use

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => /^(app|ocr)-/.test(n) && n !== CACHE && n !== OCR_CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  )
})

// A new version waits until the page asks for it, so it never changes under someone's hands
self.addEventListener('message', (event) => {
  if (event.data === 'activate') self.skipWaiting()
})

// A tap on a reminder opens the app, or brings it to the front
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then((open) => (open[0] ? open[0].focus() : self.clients.openWindow(event.notification.data.to)))
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api')) return
  if (request.mode === 'navigate') {
    event.respondWith(new Response(INDEX_HTML, { headers: { ...self.__HEADERS__, 'Content-Type': 'text/html; charset=utf-8' } }))
  } else if (url.pathname.startsWith('/ocr/')) {
    event.respondWith(caches.open(OCR_CACHE).then(async (cache) => {
      const saved = await cache.match(url.pathname)
      if (saved) return saved
      const response = await fetch(request)
      if (response.ok) event.waitUntil(cache.put(url.pathname, response.clone()))
      return response
    }))
  } else if (FILES.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(url.pathname)) || fetch(request)))
  }
})
