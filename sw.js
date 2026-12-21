/* مخزن ورشة آل هاشم — Service Worker
   الصفحات (HTML) بتتطلب من الشبكة الأول عشان التحديثات توصل فوراً،
   والكاش احتياطي لو النت قطع أو بطيء. الملفات الثابتة والصور من
   الكاش الأول للسرعة. البيانات نفسها بتيجي دايماً من السيرفر
   (Apps Script) ومش بتتخزن هنا. */
var CACHE_NAME = 'hashim-factory-v18';
var SHELL = ['./', 'index.html', 'order.html', 'picking.html', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) { return cache.addAll(SHELL); }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function cachePut(req, res) {
  if (res && res.ok) {
    var copy = res.clone();
    caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
  }
  return res;
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  // طلبات السيرفر (Apps Script) وخارج النطاق: سيبها تعدي للشبكة على طول، من غير تخزين.
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  var isPage = req.mode === 'navigate' || /\.html($|\?)/.test(new URL(req.url).pathname + new URL(req.url).search);

  if (isPage) {
    // Network-first للصفحات: الجديد الأول، والكاش احتياطي لو النت
    // قطع أو اتأخر عن 3 ثواني (عشان النت الضعيف ميعلّقش الصفحة).
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(req).then(function (res) { return cachePut(req, res); });
        if (!cached) {
          return network.catch(function () { return caches.match('index.html'); });
        }
        var timeout = new Promise(function (resolve) {
          setTimeout(function () { resolve(cached); }, 3000);
        });
        return Promise.race([network, timeout]).catch(function () { return cached; });
      })
    );
    return;
  }

  // Cache-first للملفات الثابتة والصور + تحديث الكاش في الخلفية.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (cached) {
      if (cached) {
        fetch(req).then(function (res) { cachePut(req, res); }).catch(function () {});
        return cached;
      }
      return fetch(req).then(function (res) { return cachePut(req, res); });
    })
  );
});
