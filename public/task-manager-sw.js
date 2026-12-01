/* Colortek Task Manager Service Worker (Background Web Push + Click-Through) */

const TASK_MANAGER_URL = '/?view=task_manager';

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Colortek Task Manager',
    body: 'You have a new task update.',
    url: TASK_MANAGER_URL,
    tag: 'colortek-task',
    data: {},
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = Object.assign({}, payload, parsed);
    } catch (_) {
      payload.body = event.data.text() || payload.body;
    }
  }

  const options = {
    body: payload.body,
    icon: '/task-manager-icon-192.png',
    badge: '/task-manager-icon-192.png',
    tag: payload.tag || 'colortek-task',
    renotify: true,
    requireInteraction: true,
    data: {
      url: payload.url || TASK_MANAGER_URL,
      taskId: payload.data && payload.data.task_id ? payload.data.task_id : null,
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || TASK_MANAGER_URL;
  const taskId = data.taskId || null;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if (!client.url || !client.url.startsWith(self.location.origin)) continue;
        if (client.url.includes('view=task_manager')) {
          if ('focus' in client) {
            client.focus();
          }
          client.postMessage({ type: 'OPEN_TASK', taskId, url: targetUrl });
          return;
        }
        // A Lab tab is open: navigate it into the Task Manager at the task.
        if ('navigate' in client) {
          return client.navigate(targetUrl).then((navigated) => {
            if (navigated && 'focus' in navigated) navigated.focus();
          });
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
