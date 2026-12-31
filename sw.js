// notifications only; the app itself always loads fresh
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', () => {});
self.addEventListener('push', e => { let d = {}; try { d = e.data.json(); } catch {} e.waitUntil(self.registration.showNotification(d.title || 'Promptopia Studio', { body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: d.id || 'studio', data: { id: /^[\w-]*$/.test(d.id || '') ? d.id : '' } })); });
self.addEventListener('notificationclick', e => { e.notification.close(); const id = e.notification.data?.id || ''; e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => { if (l.length) { l[0].postMessage({ id }); return l[0].focus(); } return clients.openWindow('./' + (id ? '#v=' + id : '')); })); });
