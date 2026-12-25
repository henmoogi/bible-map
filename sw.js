/* 성경 앱 서비스워커: 앱 화면을 저장해 두어 인터넷 없이도 열리게 한다.
   저장본을 먼저 보여 주고 뒤에서 새 판을 받아 두므로, 고친 판은 다음에 열 때 나온다.
   파일 목록(ASSETS)을 바꿀 때만 아래 버전 숫자를 올린다. */
var PREFIX = "bible-app-";
var CACHE = PREFIX + "v11";
var ASSETS = ["./", "./index.html", "./manifest.json",
  "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        // 같은 주소(henmoogi.github.io)를 쓰는 다른 앱의 저장본은 지우지 않는다
        if (k.indexOf(PREFIX) === 0 && k !== CACHE) return caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== self.location.origin) return;  // 성경 본문 받기는 그대로 보낸다
  e.respondWith(
    caches.open(CACHE).then(function (c) {
      return c.match(e.request, { ignoreSearch: true }).then(function (hit) {
        // 브라우저가 따로 갖고 있는 옛 파일이 아니라 서버의 지금 판을 확인한다
        var fresh = fetch(e.request.url, { cache: "no-cache" }).then(function (res) {
          if (res.ok) return c.put(e.request, res.clone()).then(function () { return res; });
          return res;
        });
        if (hit) { e.waitUntil(fresh.catch(function () {})); return hit; }
        return fresh.catch(function () {
          if (e.request.mode === "navigate") return c.match("./index.html");
          return Response.error();
        });
      });
    })
  );
});
