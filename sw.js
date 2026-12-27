/* Dun Scan · lưu sẵn trang và thư viện để mở nhanh, dùng được cả khi mất mạng */
const CACHE = 'dunscan-v18';
const SHELL = ['./', 'index.html', 'style.css?v=18', 'icons.js?v=18', 'i18n.js?v=18', 'app.js?v=18', 'extra.js?v=18', 'scan.js?v=18', 'camera.js?v=18', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || /googleapis\.com\/(upload|drive)|accounts\.google\.com/.test(url.href)) return;
  // trang chính: lấy bản mới nếu có mạng, mất mạng thì dùng bản đã lưu
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put('./', c)); return r; }).catch(() => caches.match('./')));
    return;
  }
  // còn lại (code, thư viện, font, dữ liệu OCR): dùng bản đã lưu, đồng thời cập nhật ngầm
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
