// Palavras do Universo — Service Worker
// Handles push notifications for daily messages

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Fetch handler: Chrome requires one for the site to be installable as a PWA.
// Network-only passthrough for now; a real offline cache is a separate step.
self.addEventListener("fetch", (event) => {
  event.respondWith(fetch(event.request));
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    const parsed = event.data.json();
    payload = parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? parsed
      : { body: typeof parsed === "string" ? parsed : undefined };
  } catch {
    payload = { title: "Palavras do Universo", body: event.data.text() };
  }

  const title = payload.title ?? "Palavras do Universo";
  const options = {
    body: payload.body ?? "Sua mensagem de hoje está pronta.",
    icon: payload.icon ?? "/assets/palavras-symbol.webp",
    tag: payload.tag ?? "pdu-daily",
    renotify: true,
    data: { url: payload.url ?? "/" },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const home = new URL("/", self.location.origin).href;
  let url = home;
  try {
    const candidate = new URL(event.notification.data?.url ?? "/", self.location.origin);
    url = candidate.origin === self.location.origin ? candidate.href : home;
  } catch {
    url = home;
  }

  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url === url && "focus" in client) return client.focus();
        }
        return clients.openWindow(url);
      })
  );
});
