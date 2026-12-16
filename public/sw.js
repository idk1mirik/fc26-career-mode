// Минимальный сервис-воркер: делает приложение устанавливаемым. Ничего не кэширует,
// поэтому после обновления игры всегда загружается свежая версия.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => { /* запросы идут напрямую в сеть */ });
