const CACHE='everymind-shell-v36-apex-reality';
const root=new URL('./',self.registration.scope);
const assets=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./local-ai.mjs','./pretrained.mjs','./cloud-client.mjs','./cloud-config.mjs'];
const shell=new Set(assets.map(p=>new URL(p,root).href));
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(assets.map(p=>new Request(new URL(p,root),{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const req=event.request, url=new URL(req.url);
 if(req.method!=='GET'||url.origin!==root.origin||!url.pathname.startsWith(root.pathname))return;
 if(req.mode==='navigate') {
  event.respondWith((async()=>{
   try{return await fetch(req,{cache:'no-store'});}catch(err){
    const cached=await (await caches.open(CACHE)).match(new URL('./',root));
    if(cached)return cached;throw err;
   }
  })());
 } else if(shell.has(url.href)) {
  event.respondWith((async()=>{const cache=await caches.open(CACHE);return (await cache.match(req))||fetch(req);})());
 }
});
