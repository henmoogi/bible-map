/* 성경 지도 앱 서비스워커: 앱 화면을 저장해 두어 인터넷 없이도 열리게 한다.
   저장본을 먼저 보여 주고 뒤에서 서버의 새 판을 받는다. 내용이 바뀌었으면 화면에 "새 판이 나왔습니다"를 띄우게 알린다.
   파일 목록(ASSETS)이나 이 파일을 바꿀 때 아래 버전 숫자를 올린다. */
var PREFIX = "bible-app-";
var CACHE = PREFIX + "v14";
var QUIET = /^bible-app-v(9|10|11|12)$/;   // 알림이 없던 판. 여기서 넘어올 때는 열린 화면을 한 번 저절로 새로 연다
var PAGE = new URL("./", self.location).href;
var ASSETS = ["./", "./manifest.json", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(ASSETS.map(function (u) {
        var k = new URL(u, self.location).href;
        // 브라우저가 따로 갖고 있는 옛 파일이 섞이지 않게 서버에서 바로 받는다
        return fetch(k, { cache: "reload" }).then(function (r) {
          if (!r.ok) throw new Error(k + " " + r.status);
          return c.put(k, r);
        });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      var quiet = keys.some(function (k) { return QUIET.test(k); });
      var old = keys.some(function (k) { return k.indexOf(PREFIX) === 0 && k !== CACHE; });
      return Promise.all(keys.map(function (k) {
        // 같은 주소(henmoogi.github.io)를 쓰는 다른 앱의 저장본은 지우지 않는다
        if (k.indexOf(PREFIX) === 0 && k !== CACHE) return caches.delete(k);
      })).then(function () { return self.clients.claim(); }).then(function () {
        if (!old) return;
        return self.clients.matchAll({ type: "window" }).then(function (list) {
          list.forEach(function (w) {
            if (w.url.indexOf(PAGE) !== 0) return;
            if (quiet) w.navigate(w.url).catch(function () {});
            else w.postMessage({ bible: "new" });   // 저장본 번호가 오른 때도 새 판이라고 알린다
          });
        });
      });
    })
  );
});

// 서버의 화면을 받아 저장본과 다르면 바꾸고, 그 화면에 알린다
function check(clientId) {
  return Promise.all([caches.open(CACHE), fetch(PAGE, { cache: "no-cache" })]).then(function (r) {
    var c = r[0], res = r[1];
    if (!res.ok) return;
    return c.match(PAGE).then(function (old) {
      return Promise.all([old ? old.text() : "", res.clone().text()]).then(function (x) {
        if (x[0] === x[1]) return;
        return c.put(PAGE, res).then(function () {
          if (old && clientId) return self.clients.get(clientId).then(function (w) { if (w) w.postMessage({ bible: "new" }); });
        });
      });
    });
  }).catch(function () {});
}

self.addEventListener("message", function (e) {
  if (e.data && e.data.bible === "check" && e.source) e.waitUntil(check(e.source.id));
});

self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET") return;
  if (new URL(e.request.url).origin !== self.location.origin) return;  // 성경 본문 받기는 그대로 보낸다
  if (e.request.mode === "navigate" && /\/(index\.html)?$/.test(new URL(e.request.url).pathname)) {
    // 주소 뒤에 ?… 이 붙어 열려도 늘 같은 저장본을 쓴다
    e.respondWith(caches.open(CACHE).then(function (c) { return c.match(PAGE); }).then(function (hit) {
      return hit || fetch(e.request);
    }));
    e.waitUntil(check(e.resultingClientId));
    return;
  }
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(e.request.url).then(function (hit) { return hit || fetch(e.request); });
  }));
});
