self.addEventListener("push", event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch {}
  const title = data.title || "BRMMONEY Community";
  const options = {
    body: data.body || "You have a new community update.",
    icon: "/brm-community/assets/branding-real-moments-emblem.webp",
    badge: "/brm-community/assets/branding-real-moments-emblem.webp",
    data: { url: data.url || "/brm-community/" },
    tag: data.tag || "brm-community-update",
    renotify: false
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const requested = event.notification.data && event.notification.data.url || "/brm-community/";
  let target = new URL(requested, self.location.origin);
  if (target.origin !== self.location.origin) target = new URL("/brm-community/", self.location.origin);
  event.waitUntil(clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const client of list) {
      if (client.url.startsWith(self.location.origin + "/brm-community/") && "focus" in client) {
        client.navigate(target.href);
        return client.focus();
      }
    }
    return clients.openWindow(target.href);
  }));
});