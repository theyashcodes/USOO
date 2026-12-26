self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Network-first pass-through so Chrome/Android/Desktop recognize USOO as installable
  // without caching sensitive authenticated or E2EE responses.
});
