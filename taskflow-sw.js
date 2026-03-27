// ═══════════════════════════════════════════════════════════════
// TaskFlow Service Worker  (taskflow-sw.js)
// ═══════════════════════════════════════════════════════════════
// This file MUST sit in the same folder as taskflow.html.
// It intercepts notification action button clicks so "Mark Complete"
// works even when the app tab is closed.
// ═══════════════════════════════════════════════════════════════

self.addEventListener('install',  () => self.skipWaiting());
self.addEventListener('activate', e  => e.waitUntil(self.clients.claim()));

// ── Message from app page → show notification with action buttons ──
self.addEventListener('message', e => {
  if (!e.data || e.data.type !== 'SHOW_NOTIFICATION') return;
  const { title, body, tag, actions, data } = e.data;
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag,
      actions: actions || [],
      data:    data || {},
      requireInteraction: false,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="%230f2040"/><text x="32" y="44" font-size="36" text-anchor="middle">📋</text></svg>'
    })
  );
});

// ── Notification click (tapping the notification body) ─────────
self.addEventListener('notificationclick', e => {
  const { action, notification } = e;
  notification.close();

  if (action === 'complete') {
    // Mark the task complete via the stored Script URL
    const taskId    = notification.data && notification.data.taskId;
    const scriptUrl = notification.data && notification.data.scriptUrl;

    if (taskId) {
      e.waitUntil(
        // First try to message an open client (tab) to handle it in-app
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
          if (clients.length > 0) {
            // App is open — send message so it handles state + sync
            clients[0].postMessage({ type: 'COMPLETE_TASK', taskId });
            clients[0].focus();
            return;
          }

          // App is closed — write directly to Sheets if URL available,
          // then store in IDB for local pickup when app next opens
          const pending = { taskId, completedAt: new Date().toISOString() };

          // Store in IndexedDB so the app picks it up on next open
          const dbReq = indexedDB.open('taskflow_sw', 1);
          dbReq.onupgradeneeded = ev => ev.target.result.createObjectStore('pending_completions', { keyPath: 'taskId' });
          dbReq.onsuccess = ev => {
            ev.target.result.transaction('pending_completions','readwrite')
              .objectStore('pending_completions').put(pending);
          };
        })
      );
    }
  } else {
    // Default tap — open/focus the app
    e.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
        if (clients.length > 0) { clients[0].focus(); return; }
        return self.clients.openWindow('./taskflow.html');
      })
    );
  }
});
