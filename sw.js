/* ELITE TRAIN PWA service worker */
importScripts("./version.js");
const CACHE_NAME = "elite-train-" + APP_VERSION;
const CORE_ASSETS = [
  "./index.html",
  "./controls.js",
  "./roadway.js",
  "./occlusion.js",
  "./forests.js",
  "./graphics.js",
  "./updates.js",
  "./details.js",
  "./scene.js",
  "./traffic.js",
  "./world.js",
  "./rider.js",
  "./styles.css",
  "./app.js",
  "./summary.js",
  "./version.js",
  "./rides.js",
  "./image.js",
  "./flow.js","./simulation.js","./surface.js","./motion.js","./views.js","./exercises.js","./atlas-data.js","./atlas.js","./coach.js","./bridges.js","./ride-options.js","./offline.js","./terrain.js","./packfiles.js",
  "./ride.js",
  "./settings.js",
  "./theme.js",
  "./devices.js",
  "./config.js",
  "./maplayers.js",
  "./extend.js",
  "./hud.js",
  "./roads.js","./roam.js",
  "./activity.js","./gym-plans.js","./strength.js",
  "./workout.js","./studio.js","./plans.js","./formats.js","./training.js","./launch.js","./music.js",
  "./bike.js",
  "./maplibre/local.js",
  "./maplibre/maplibre-gl.css",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png",
  "./apple-touch-icon.png",
  "./favicon-64.png"
];

const assetUrl = (path) => new URL(path, self.registration.scope).href;

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Cache the application shell. Do not cache the scope root here: some hosts
    // redirect it, which can make Cache.addAll reject the entire installation.
    await cache.addAll(CORE_ASSETS.map((p) => new Request(assetUrl(p), { cache: "reload" })));
    // Pierwsza instalacja może ruszyć od razu. Nowe wydanie czeka na zgodę
    // lub na zamknięcie wszystkich okien poprzedniej wersji.
    if(!self.registration.active)await self.skipWaiting();
  })());
});

const TILE_CACHE = "elite-train-tiles";
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith("elite-train-") && key !== CACHE_NAME && key !== TILE_CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if(url.href.startsWith(assetUrl("./atlas/")))return; // Media pod kontrolą menedżera pakietów.
  // Kafelki OSM: zapisujemy tylko te już obejrzane (bez pobierania na zapas). Satelita zawsze z sieci.
  if (url.hostname === "tile.openstreetmap.org") {
    event.respondWith((async () => {
      const cache = await caches.open(TILE_CACHE);
      try {
        const response = await fetch(request);
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil((async () => {
            await cache.put(request, copy);
            const keys = await cache.keys();
            if (keys.length > 1500) await Promise.all(keys.slice(0, keys.length - 1400).map((k) => cache.delete(k)));
          })());
        }
        return response;
      } catch (error) {
        const cached = await cache.match(request);
        if (cached) return cached;
        throw error;
      }
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Nigdy nie zapisuj strony testowej ani innego dokumentu w miejscu aplikacji.
  if (request.mode === "navigate" && ![assetUrl("./"), assetUrl("./index.html")].includes(url.origin + url.pathname)) return;
  if (url.pathname.startsWith(new URL("./tests/", self.registration.scope).pathname)) return;

  // Kod jednej wersji zawsze pochodzi z tego samego zestawu plików.
  const key=request.mode==="navigate"?assetUrl("./index.html"):url.origin+url.pathname;
  if(!shell.has(key))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    return await cache.match(key)||fetch(request);
  })());
});

const shell=new Set(CORE_ASSETS.map(assetUrl));
self.addEventListener("message",event=>{
  const reply=event.ports[0];
  if(!reply)return;
  if(event.data==="version")reply.postMessage(APP_VERSION);
  if(event.data==="install")event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    if(windows.some(w=>w.id!==event.source.id&&w.url.startsWith(self.registration.scope))){
      reply.postMessage("other");return;
    }
    await self.skipWaiting();
    reply.postMessage("ok");
  })());
});
