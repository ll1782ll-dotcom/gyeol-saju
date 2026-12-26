/* 오늘의 한 줄 — 오프라인 우선 서비스 워커
 * 범위: ./ (https://ll1782ll-dotcom.github.io/gyeol-saju/journal/)
 * 같은 출처의 앱 파일은 캐시 우선, 외부 웹폰트는 네트워크 우선(실패 시 조용히 빈 응답).
 * 내용을 고칠 때는 VERSION을 올리면 activate 단계에서 이전 캐시가 정리된다.
 */
const VERSION = "journal-v1";
const CORE_CACHE = `${VERSION}-core`;
const FONT_CACHE = `${VERSION}-fonts`;

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CORE_CACHE)
      .then(cache => cache.addAll(CORE_ASSETS.map(url => new Request(url, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key !== CORE_CACHE && key !== FONT_CACHE)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;

  // 외부 폰트 등 교차 출처 요청: 네트워크 우선, 받으면 저장해 두고, 실패하면 조용히 빈 응답
  if (url.origin !== self.location.origin) {
    event.respondWith(
      caches.open(FONT_CACHE).then(async cache => {
        try {
          const fresh = await fetch(req);
          if (fresh && (fresh.ok || fresh.type === "opaque")) {
            cache.put(req, fresh.clone()).catch(() => {});
          }
          return fresh;
        } catch {
          const cached = await cache.match(req);
          if (cached) return cached;
          const dest = req.destination;
          if (dest === "style") {
            return new Response("", { status: 200, headers: { "Content-Type": "text/css; charset=utf-8" } });
          }
          if (dest === "script") {
            return new Response("", { status: 200, headers: { "Content-Type": "text/javascript; charset=utf-8" } });
          }
          return new Response("", { status: 204, statusText: "No Content" });
        }
      })
    );
    return;
  }

  // 같은 출처(앱 파일): 캐시 우선, 없으면 네트워크에서 받아 저장
  event.respondWith(
    caches.open(CORE_CACHE).then(async cache => {
      const cached = await cache.match(req);
      if (cached) return cached;
      try {
        const fresh = await fetch(req);
        if (fresh && fresh.ok && fresh.type === "basic") {
          cache.put(req, fresh.clone()).catch(() => {});
        }
        return fresh;
      } catch {
        if (req.mode === "navigate") {
          const fallback = (await cache.match("./index.html")) || (await cache.match("./"));
          if (fallback) return fallback;
        }
        return new Response("", { status: 503, statusText: "Offline" });
      }
    })
  );
});
