// Siempre la versión nueva; sin conexión, la última pantalla que se vio
const C='consultor-pantalla';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{if(e.request.mode!=='navigate'||new URL(e.request.url).pathname.includes('/v/'))return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put('./',k)))}return r}).catch(()=>caches.open(C).then(c=>c.match('./')).then(r=>r||Response.error())))});
