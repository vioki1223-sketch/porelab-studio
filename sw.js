// PoreLab 8.0 Mobile · 作用域隔离 + 内容哈希预缓存 + 无陈旧图集混配 Service Worker
const CACHE_NAME = "porelab-studio-v8-5e03591fd7";
const PRECACHE_URLS = ["./index.html","./manifest.webmanifest","./assets/apple-touch-icon.png","./assets/index-BEbCQeut.css","./assets/index-DNNG3aXr.js","./assets/studio_emblem.webp","./assets/tool_icons.webp","./assets/tools_atlas.webp","./assets/clay/zone_nose_tip.webp","./assets/clay/zone_nose_wing.webp","./assets/clay/zone_t_zone.webp","./assets/clay/zone_chin.webp","./assets/clay/zone_back.webp","./assets/portraits/client_programmer.webp","./assets/portraits/client_hotpot.webp","./assets/portraits/client_bride.webp","./assets/portraits/client_professor.webp","./assets/portraits/client_star.webp","./assets/portraits/client_curator.webp","./assets/portraits/client_asmr.webp","./assets/portraits/client_photographer.webp"];
const CORE_SHELL_RE = /(?:\/index\.html$|\/assets\/index-[^/]+\.(?:js|css)$)/;
const HASHED_ASSET_RE = /\/assets\/index-[^/]+\.(?:js|css)$/;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.all(
        PRECACHE_URLS.map((url) => {
          const req = new Request(url, { cache: 'no-cache', credentials: 'same-origin' });
          const p = cache.add(req);
          // 核心壳文件安装失败时中止切换，防止弱网带着空缓存激活并删除旧可用缓存；其余装饰大图静默容错
          return CORE_SHELL_RE.test(url) ? p : p.catch(() => {});
        })
      )
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('porelab-studio-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (self.registration && self.registration.scope && !url.href.startsWith(self.registration.scope)) return;

  // HTML 导航强制跳过 GitHub Pages HTTP 缓存并允许安全重定向，且严格读当前 CACHE_NAME 杜绝跨旧版本命中！
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin', redirect: 'follow' }))
        .then((resp) => {
          if (resp && resp.ok) {
            const clone = resp.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put('./index.html', clone)).catch(() => {}));
            return resp;
          }
          return caches.open(CACHE_NAME).then((c) => c.match('./index.html')).then((cached) => cached || resp);
        })
        .catch(() =>
          caches.open(CACHE_NAME).then((c) => c.match('./index.html')).then((cached) => cached || Response.error())
        )
    );
    return;
  }

  // 带内容哈希的 JS/CSS 不可变包：纯 Cache-First 零冗余重拉
  if (HASHED_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((resp) => {
            if (resp && resp.ok && resp.type === 'basic') {
              const clone = resp.clone();
              event.waitUntil(cache.put(req, clone).catch(() => {}));
            }
            return resp;
          }).catch(() => Response.error());
        })
      )
    );
    return;
  }

  // 其余非哈希静态资源（图集/图片/音频）：仅命中当前版本缓存 + 后台强制绕过 HTTP 缓存更新且包入 waitUntil！
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        const netPromise = fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' }))
          .then((resp) => {
            if (resp && resp.ok && resp.type === 'basic') {
              const clone = resp.clone();
              return cache.put(req, clone).catch(() => {}).then(() => resp);
            }
            return resp;
          })
          .catch(() => cached || Response.error());
        if (cached) {
          event.waitUntil(netPromise.catch(() => {}));
          return cached;
        }
        return netPromise;
      })
    )
  );
});
