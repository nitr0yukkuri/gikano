const CACHE_NAME = 'gikano-app-__BUILD_VERSION__'
const SHELL_PATHS = [
  '/manifest.webmanifest',
  '/icons/gikano-icon-192.png',
  '/icons/gikano-icon-512.png',
  '/icons/gikano-icon-180.png',
  '/icons/favicon-code-heart-16.png',
  '/icons/favicon-code-heart-32.png',
  '/logo-sidebar-transparent.png',
  '/logo-sidebar.png',
  '/logo.png',
  '/characters/rust.png',
  '/characters/rust-cutout.png',
  '/characters/javascript.png',
  '/characters/c.png',
  '/characters/assembly.png',
  '/characters/javascript-cutout.png',
  '/characters/c-cutout.png',
  '/characters/assembly-cutout.png',
  '/scene/rust.webp',
  '/scene/rust-story.png',
  '/scene/javascript.webp',
  '/scene/c.webp',
  '/scene/assembly.webp',
  '/scene/letters.png',
  '/scene/letters-festival.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME)
    const response = await fetch('/')
    if (!response.ok) throw new Error('Could not cache the application shell')
    await cache.put(new URL('/', self.location.origin), response.clone())
    await cache.put(new URL('/index.html', self.location.origin), response.clone())

    const html = await response.text()
    const bundledAssets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
      .map((match) => new URL(match[1], self.location.origin))
      .filter((url) => url.origin === self.location.origin && /\.(?:js|css)$/.test(url.pathname))
      .map((url) => url.href)

    const requiredAssets = [...new Set(bundledAssets)]
    if (!requiredAssets.some((path) => new URL(path).pathname.endsWith('.js')) ||
      !requiredAssets.some((path) => new URL(path).pathname.endsWith('.css'))) {
      throw new Error('Could not find the application JavaScript and CSS bundles')
    }

    await Promise.all(requiredAssets.map(async (path) => {
      const asset = await fetch(path)
      const expectedType = path.endsWith('.js') ? /javascript/i : /text\/css/i
      if (!asset.ok || !expectedType.test(asset.headers.get('content-type') || '')) {
        throw new Error(`Could not cache required application asset: ${path}`)
      }
      await cache.put(new URL(path, self.location.origin), asset)
    }))

    await Promise.all(SHELL_PATHS.map(async (path) => {
      try {
        const asset = await fetch(path)
        if (asset.ok) await cache.put(new URL(path, self.location.origin), asset)
      } catch {
        // The app shell can still be installed when a nonessential image fails.
      }
    }))
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('gikano-app-') && key !== CACHE_NAME).map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request)
        if (response.ok) {
          const cache = await caches.open(CACHE_NAME)
          await cache.put(new URL('/', self.location.origin), response.clone())
        }
        return response
      } catch {
        return (await caches.match(request)) || (await caches.match(new URL('/', self.location.origin))) || Response.error()
      }
    })())
    return
  }

  if (!/\.(?:js|css|png|webp|svg|ico|webmanifest|woff2|vrm|vrma)$/.test(url.pathname)) return
  event.respondWith((async () => {
    const cached = await caches.match(request)
    if (cached) return cached
    const response = await fetch(request)
    if (response.ok) {
      const cache = await caches.open(CACHE_NAME)
      await cache.put(request, response.clone())
    }
    return response
  })())
})
