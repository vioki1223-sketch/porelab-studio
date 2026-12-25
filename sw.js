// PoreLab 7.0 Mobile · 构建期自动灌注版本哈希 + 核心资产预缓存 Service Worker
const CACHE_NAME = "porelab-studio-v7-a01691153b";
const PRECACHE_URLS = ["./","./index.html","./manifest.webmanifest","./assets/apple-touch-icon.png","./assets/index-CDaB_o3K.css","./assets/index-rEGYwILK.js","./assets/studio_emblem.webp","./assets/tool_icons.webp","./assets/tools_atlas.webp","./assets/clay/zone_nose_tip.webp","./assets/clay/zone_nose_wing.webp","./assets/clay/zone_t_zone.webp","./assets/clay/zone_chin.webp","./assets/clay/zone_back.webp","./assets/portraits/client_programmer.webp","./assets/portraits/client_hotpot.webp","./assets/portraits/client_bride.webp","./assets/portraits/client_professor.webp","./assets/portraits/client_star.webp","./assets/portraits/client_curator.webp","./assets/portraits/client_asmr.webp","./assets/portraits/client_photographer.webp"];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'no-cache' })).catch(() => {})
        )
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // HTML 导航强制跳过 GitHub Pages 10min HTTP 缓存，统一归档至 './index.html' 彻底杜绝发版白屏与查询串重复缓存！
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).then((resp) => {
        if (resp && resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put('./index.html', clone)).catch(() => {});
          return resp;
        }
        return caches.match('./index.html').then((cached) => cached || resp);
      }).catch(() =>
        caches.match('./index.html').then((cached) => cached || Response.error())
      )
    );
    return;
  }

  // 静态资源（hashed JS/CSS/WebP/M4A）Stale-While-Revalidate，离线未命中回退标准 Response.error() 永不抛 undefined TypeError
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req).then((resp) => {
        if (resp && resp.ok && resp.type === 'basic') {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone)).catch(() => {});
        }
        return resp;
      }).catch(() => cached || Response.error());
      return cached || networkFetch;
    })
  );
});
