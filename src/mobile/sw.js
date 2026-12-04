const CACHE='suit-tech-mobile-v4';
const ASSETS=['/','/index.html','/style.css','/app.js','/manifest.webmanifest','/icon.svg'];
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(ASSETS);
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('suit-tech-mobile-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||url.pathname.startsWith('/api/')) return;
  if(event.request.method!=='GET') return;
  event.respondWith((async()=>{
    try {
      const response=await fetch(event.request,{cache:'no-store'});
      if(response&&response.ok){
        const cache=await caches.open(CACHE);
        cache.put(event.request,response.clone());
      }
      return response;
    } catch(error) {
      const cached=await caches.match(event.request);
      if(cached) return cached;
      throw error;
    }
  })());
});
