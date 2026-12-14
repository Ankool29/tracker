// Cache hors ligne : la page d'abord depuis le réseau, sinon depuis le cache.
const C='tracker-v36';
const FILES=['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png','./orca.js','./micro.js','./idees.js','./matrice.js','./visu.js','./milk/butterchurn.min.js','./milk/presets.min.js','./mi-worklet.js','./mi.wasm','./sunvox/sunvox.js','./sunvox/sunvox.wasm','./sunvox/sunvox_lib_loader.js'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  e.respondWith(fetch(e.request,{cache:'no-cache'}).then(r=>{const cp=r.clone();if(r.ok)caches.open(C).then(c=>c.put(e.request,cp));return r}).catch(()=>caches.match(e.request,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
});
