const RELEASE = 87;
const CACHE = "fitness-2027-v" + RELEASE + "-final";
const IMAGE_CACHE = "fitness-static-images-v24185";
const CORE = [
  "./index.html",
  "./manifest.webmanifest?v=24240",
  "./icon-192-v241.png",
  "./fitness-restauration.css?v=87",
  "./app.css?v=gold-reference-v8-clean",
  "./data.js?v=ath-a-sled-2",
  "./sheet-layouts.js",
  "./thumbnail-map.js?v=24253",
  "./program-2027.js?v=87",
  "./engine-2027.js?v=87",
  "./session-2027.js?v=87",
  "./progression-2027.js?v=87",
  "./bridge-2027.js?v=87",
  "./attendance-2027.js?v=87",
  "./athletic-2027.js?v=87",
  "./cardio-session-2027.js?v=87",
  "./cycle.js?v=87",
  "./fitness-usage.js?v=87",
  "./fitness-adaptive.js",
  "./fitness-equipment.js",
  "./fitness-load-ocr.js",
  "./fitness-movement.js",
  "./fitness-muscles.js",
  "./fitness-muscle-view.js",
  "./fitness-recommendations.js",
  "./fitness-cross.js",
  "./fitness-strategy.js",
  "./fitness-audit.js",
  "./storage.js?v=87",
  "./sync.js?v=87",
  "./references-2027.js?v=87",
  "./fitness-insights.js?v=87",
  "./fitness.js?v=87",
  "./app.js?v=2027-v87",
];
const OPTIONAL_IMAGES = [
  "./fiches/ABDOS/A/G2A_EX08_Releve de jambes.png",
  "./miniatures/FM1/08_crunch_poulie_haute_a_genoux.jpg",
  "./fiches/FM1/FM1_EX08_Crunch a la poulie haute a genoux.png",
  "./assets/guide/G1B-01.jpg",
  "./assets/guide/G1B-06.jpg",
  "./assets/guide/G1B-05.jpg",
  "./assets/guide/G1B-03.jpg",
  "./assets/guide/G1B-04.jpg",
  "./assets/guide/G1B-07.jpg",
  "./assets/guide/FM2-01.jpg",
  "./assets/guide/FM2-05.jpg",
  "./miniatures/G1A/05_curl_biceps_barre_EZ_debout_v24251.png",
  "./miniatures/G1A/05_curl_biceps_barre_EZ_debout_vertical_v24253.png",
  "./assets/card-g1-maquette-finale-v24254.png",
  "./assets/card-g2-maquette-finale-v24254.png",
  "./assets/card-g3-portrait-valide-v24255.png",
  "./assets/card-g1-v22.jpg",
  "./assets/card-g1-v22.png",
  "./assets/card-g2-v22.jpg",
  "./assets/card-g2-v22.png",
  "./assets/hero-today-v20.jpg",
  "./assets/hero-progress-v20.jpg",
  "./assets/hero-history-v20.jpg",
  "./assets/today-waiting-v20.jpg",
  "./assets/guide/mensurations.jpg",
  "./fiches/FM1/FM1_EX01_Developpe incline avec halteres_VALIDE.jpg",
  "./miniatures/FM4/01_developpe_incline_halteres.jpg",
  "./assets/hero-program-v2412.jpg",
  "./assets/hero-program-official.jpg",
  "./assets/hero-today-official.jpg",
  "./assets/hero-progress-official.jpg",
  "./assets/hero-history-official.jpg",
  "./assets/today-waiting-gym-official.jpg",
  "./assets/card-g1-official.jpg",
  "./assets/card-g2-official.jpg",
  "./assets/card-g3-official.jpg",
  "./assets/card-ath-official.jpg",
  "./assets/card-fm-official.jpg",
];

const scope = new URL(self.registration.scope);
const OCR_CACHE = "fitness-local-ocr-v1";
const OCR_ASSETS = new Set([
  "vendor/ocr/tesseract.min.js", "vendor/ocr/worker.min.js",
  "vendor/ocr/lang/eng.traineddata.gz",
  ...["tesseract-core","tesseract-core-lstm","tesseract-core-simd","tesseract-core-simd-lstm"]
    .flatMap(name=>[".js",".wasm",".wasm.js"].map(ext=>"vendor/ocr/core/"+name+ext))
].map(path=>new URL(path,scope).href));
const allowedCore = new Set(CORE.map((path) => new URL(path, scope).href));

function inScope(url) {
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}
function fitnessImage(url) {
  if (!inScope(url)) return false;
  const path = url.pathname.slice(scope.pathname.length);
  return (
    /^(?:(?:miniatures|fiches|assets)\/.*|icon-(?:192|512)-v241\.png)$/i.test(
      path,
    ) && /\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(path)
  );
}
function olderRelease(key) {
  const match = /^fitness-2027-v(\d+)$/.exec(key);
  return match
    ? Number(match[1]) <= RELEASE
    : /^fitness-v24-(?:18|19|20|21|22|23|24|25)-/.test(key);
}
function validResponse(url, response) {
  const type = response.headers.get("Content-Type") || "";
  if (!response.ok || response.status === 206 || response.redirected)
    return false;
  if (fitnessImage(url)) return type.startsWith("image/");
  if (url.pathname.endsWith(".js")) return /(?:java|ecma)script/i.test(type);
  if (url.pathname.endsWith(".css")) return type.startsWith("text/css");
  if (url.pathname.endsWith(".webmanifest")) return /json/i.test(type);
  return type.startsWith("text/html");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Check the whole shell before marking the worker ready, including servers
      // that return an HTML error page with HTTP 200 for a missing script.
      const entries = await Promise.all(
        CORE.map(async (path) => {
          const url = new URL(path, scope);
          const response = await fetch(url.href, {
            cache: "reload",
            redirect: "error",
          });
          if (!validResponse(url, response))
            throw Error("Ressource invalide " + path);
          // Drain each response before awaiting the other downloads. Delaying
          // body reads can exhaust the origin’s HTTP connection slots.
          const body = await response.arrayBuffer();
          if (
            path === "./index.html" &&
            !new TextDecoder()
              .decode(body)
              .includes('src="./app.js?v=2027-v' + RELEASE + '"')
          )
            throw Error("Version de page incompatible");
          return [
            url.href,
            new Response(body, {
              headers: { "Content-Type": response.headers.get("Content-Type") },
              status: response.status,
            }),
          ];
        }),
      );
      const cache = await caches.open(CACHE);
      for (const [url, response] of entries) await cache.put(url, response);
      const images = await caches.open(IMAGE_CACHE);
      await Promise.allSettled(
        OPTIONAL_IMAGES.map(async (path) => {
          const url = new URL(path, scope);
          if (await images.match(url.href)) return;
          const response = await fetch(url.href, {
            cache: "reload",
            redirect: "error",
          });
          if (validResponse(url, response))
            await images.put(url.href, response);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const images = await caches.open(IMAGE_CACHE);
      for (const key of (await caches.keys()).filter(olderRelease)) {
        const old = await caches.open(key);
        let preserved = true;
        for (const request of await old.keys()) {
          const url = new URL(request.url);
          if (!inScope(url)) {
            preserved = false;
            continue;
          }
          if (!fitnessImage(url)) continue;
          try {
            if (await images.match(request)) continue;
            const response = await old.match(request);
            if (!response) {
              preserved = false;
              continue;
            }
            await images.put(request, response);
          } catch {
            preserved = false;
          }
        }
        if (preserved) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

async function readImage(request, url, persist) {
  const images = await caches.open(IMAGE_CACHE);
  const recent =
    (await images.match(request)) ||
    (await (await caches.open(CACHE)).match(request));
  if (recent) return recent;
  for (const key of (await caches.keys()).filter(olderRelease)) {
    const hit = await (await caches.open(key)).match(request);
    if (hit) return hit;
  }
  const response = await fetch(request);
  if (validResponse(url, response))
    persist(images.put(request, response.clone()).catch(() => {}));
  return response;
}
async function readOcrAsset(request, url, persist) {
  const cache=await caches.open(OCR_CACHE);
  const hit=await cache.match(request);
  if(hit)return hit;
  const response=await fetch(request,{redirect:"error"});
  const type=response.headers.get("Content-Type")||"";
  const valid=response.ok&&!response.redirected&&response.status!==206&&
    (url.pathname.endsWith(".js")?/(?:java|ecma)script/i.test(type):
      /^(?:application\/(?:wasm|octet-stream|gzip|x-gzip)|binary\/octet-stream)/i.test(type));
  if(valid)persist(cache.put(request,response.clone()).catch(()=>{}));
  return response;
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!inScope(url)) return;
  const appNavigation =
    request.mode === "navigate" &&
    (url.pathname === scope.pathname ||
      url.pathname === scope.pathname + "index.html");
  if (appNavigation || allowedCore.has(url.href)) {
    const key = appNavigation ? new URL("index.html", scope).href : request;
    event.respondWith(
      caches
        .open(CACHE)
        .then(async (cache) => (await cache.match(key)) || fetch(request)),
    );
  } else if (OCR_ASSETS.has(url.href)) {
    let write=Promise.resolve();
    const response=readOcrAsset(request,url,task=>{write=task;});
    event.respondWith(response);
    if(event.waitUntil)event.waitUntil(response.then(()=>write).catch(()=>{}));
  } else if (fitnessImage(url)) {
    // Keep the worker alive until the cache write completes.
    let write = Promise.resolve();
    const response = readImage(request, url, (task) => {
      write = task;
    });
    event.respondWith(response);
    if (event.waitUntil)
      event.waitUntil(response.then(() => write).catch(() => {}));
  }
});
