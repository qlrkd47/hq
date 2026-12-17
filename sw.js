/* =========================================================
   비광 · 키링 · 부이 작전 본부 — Service Worker
   원칙
   · HTML(문서) : 항상 네트워크 우선 → 오프라인일 때만 캐시 사본
   · 정적 파일  : 보조 캐시(stale-while-revalidate) → 즉시 뜨고 뒤에서 갱신
   · mantledb.sh 등 외부 API : 손대지 않음(브라우저가 그대로 네트워크로)
   ========================================================= */
const VERSION = '2026-12-17.5';
const CACHE = 'hq-static-' + VERSION;
const OFFLINE_FALLBACK = './index.html';

const PRECACHE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/style.css?v=20261217e',
  './assets/app.js?v=20261217e',
  './assets/articles.js?v=20261217e',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' })).catch(function () { /* 개별 실패는 무시 */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k.indexOf('hq-') === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('message', function (event) {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

function isHTMLRequest(request, url) {
  if (request.mode === 'navigate') return true;
  if (request.destination === 'document') return true;
  if (/\.html?$/i.test(url.pathname)) return true;
  const accept = request.headers.get('accept') || '';
  return accept.indexOf('text/html') !== -1;
}

// 브라우저 HTTP 캐시를 건너뛰고 항상 서버 최신본을 받아오는 요청을 만든다
// (navigate 요청은 init을 못 바꾸므로 URL로 다시 만든다)
function freshRequest(request) {
  try {
    return new Request(request, { cache: 'no-cache' });
  } catch (e) { /* navigate 등 init 변경 불가 → 아래에서 URL로 재구성 */ }
  try {
    return new Request(request.url, {
      cache: 'no-cache',
      credentials: request.credentials,
      headers: request.headers
    });
  } catch (e) {
    return request;
  }
}

// HTML: 네트워크 → 실패 시 캐시 사본
async function networkFirst(request) {
  try {
    const res = await fetch(freshRequest(request));
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(request, copy); });
    }
    return res;
  } catch (err) {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const shell = await caches.match(OFFLINE_FALLBACK);
    if (shell) return shell;
    return new Response('<h1>오프라인</h1><p>연결을 확인한 뒤 다시 열어 주세요.</p>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

// 정적 파일: 캐시 먼저 보여 주고, 뒤에서 최신본으로 갱신
function staleWhileRevalidate(request) {
  return caches.match(request).then(function (cached) {
    const network = fetch(request).then(function (res) {
      if (res && res.ok && res.type === 'basic') {
        const copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(request, copy); });
      }
      return res;
    }).catch(function () { return cached; });
    return cached || network;
  });
}

self.addEventListener('fetch', function (event) {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch (e) { return; }

  // 외부 도메인(mantledb.sh API 포함)은 서비스 워커가 가로채지 않는다 → 항상 실시간 네트워크
  if (url.origin !== self.location.origin) return;

  // 혹시 같은 도메인에 두는 API 경로도 우회
  if (/^\/(hq\/)?(mantledb|api)\b/.test(url.pathname)) return;

  if (isHTMLRequest(request, url)) {
    event.respondWith(networkFirst(request));
  } else {
    event.respondWith(staleWhileRevalidate(request));
  }
});
