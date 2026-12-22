self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "AuraX",
    body: "لديك إشعار جديد في حسابك",
    icon: "/icon-192.png",
    badge: "/badge-a-96.png",
    url: "/wallet",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        title: parsed.title || payload.title,
        body: parsed.body || payload.body,
        icon: parsed.icon || "/icon-192.png",
        badge: parsed.badge || "/badge-a-96.png",
        url: parsed.url || "/wallet",
      };
    } catch {
      const txt = event.data.text();
      if (txt) {
        payload.body = txt;
      }
    }
  }

  const options = {
    body: payload.body,
    icon: payload.icon,
    badge: payload.badge,
    dir: "rtl",
    lang: "ar",
    vibrate: [150, 75, 150],
    tag: `aurax-notif-${Date.now()}`,
    renotify: true,
    data: { url: payload.url },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl = event.notification?.data?.url || "/wallet";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clientList) => {
      for (const client of clientList) {
        if ("focus" in client) {
          try {
            if ("navigate" in client && client.url !== targetUrl) {
              await client.navigate(targetUrl);
            }
          } catch {
            // تجاهل خطأ الملاحة إن لم يكن مدعوماً للنافذة الحالية
          }
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
    })
  );
});
