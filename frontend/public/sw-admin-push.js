/* Service Worker dedicated exclusively to ASTAR PERFUME Admin Portal (/astar-portal/) */

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {
      title: 'ASTAR PERFUME — New Alert',
      body: event.data ? event.data.text() : 'Open Admin Portal for details.'
    };
  }

  const title = payload.title || 'ASTAR PERFUME — Admin Alert';
  const options = {
    body: payload.body || 'Tap to view in Admin Portal.',
    icon: payload.icon || '/brand/favicon-192x192.png',
    badge: payload.badge || '/brand/favicon-96x96.png',
    tag: payload.tag || `astar-admin-${payload.category || 'order'}`,
    renotify: true,
    requireInteraction: payload.requireInteraction !== false,
    vibrate: [200, 100, 200, 100, 250],
    timestamp: payload.timestamp || Date.now(),
    data: {
      url: payload.url || '/astar-portal/orders',
      category: payload.category || 'order',
      orderNumber: payload.orderNumber || ''
    }
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/astar-portal/orders';
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (client.url.includes('/astar-portal') && 'focus' in client) {
          return client.focus().then(() => {
            if ('navigate' in client) {
              return client.navigate(targetUrl);
            }
            return client;
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
