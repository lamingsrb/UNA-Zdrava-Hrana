// Obaveštenja za osoblje (Pult i Kontrolna tabla): prikaz poruke i otvaranje porudžbine na dodir.
// Ništa se ne kešira, pa zastarele strane nisu moguće.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let message = {}
  try {
    message = event.data ? event.data.json() : {}
  } catch {
    message = {}
  }
  event.waitUntil(
    self.registration.showNotification(message.title || 'UNA prodavnica', {
      body: message.body || '',
      tag: message.tag || 'una',
      renotify: true,
      icon: '/una-logo-192.png',
      badge: '/una-logo-192.png',
      vibrate: [180, 80, 180],
      data: { url: typeof message.url === 'string' && message.url.startsWith('/') ? message.url : null },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const area = new URL(self.registration.scope).pathname.startsWith('/admin') ? '/admin' : '/pult'
  const wanted = (event.notification.data && event.notification.data.url) || area
  // porudžbina ima istu stranu u oba dela; vlasnik ostaje u Kontrolnoj tabli
  const path = area === '/admin' ? wanted.replace(/^\/pult\/porudzbina\//, '/admin/porudzbine/') : wanted.replace(/^\/admin\/porudzbine\//, '/pult/porudzbina/')
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      const open = clients.find((client) => new URL(client.url).pathname.startsWith(area) && 'navigate' in client)
      return open ? open.focus().then((client) => client.navigate(path)) : self.clients.openWindow(path)
    }),
  )
})
