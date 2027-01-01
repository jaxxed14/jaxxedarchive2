// Scope is /preview/run/ only. No credentials or private files go into Cache Storage.
// The verified top-level preview tab decides which bytes to serve on each request.
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('message', e => {
  if(e.data==='preview-id' && e.source?.frameType==='top-level' && new URL(e.source.url).pathname==='/preview/')
    e.ports[0]?.postMessage(e.source.id);
});
const mime={
  html:'text/html; charset=utf-8',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',
  wasm:'application/wasm',svg:'image/svg+xml',png:'image/png',webp:'image/webp',avif:'image/avif',
  jpg:'image/jpeg',jpeg:'image/jpeg',gif:'image/gif',ico:'image/x-icon',mp3:'audio/mpeg',wav:'audio/wav',
  ogg:'audio/ogg',mp4:'video/mp4',webm:'video/webm',woff2:'font/woff2',woff:'font/woff',ttf:'font/ttf',txt:'text/plain'
};
const root='/preview/run/';
function ask(owner,path) {
  return new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>{channel.port1.close();reject(Error('Preview closed'));},35000);
    channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
    owner.postMessage({type:'preview-read',path},[channel.port2]);
  });
}
async function serve(req,url) {
  const id=url.pathname.slice(root.length).split('/')[0];
  const prefix=root+id+'/';
  const tab=id && await self.clients.get(id);
  if(!tab || tab.frameType!=='top-level' || new URL(tab.url).pathname!=='/preview/' || req.destination==='document')
    return Response.redirect(url.origin+'/');
  const relative=url.pathname.slice(prefix.length);
  const path=decodeURIComponent(relative)+(relative.endsWith('/')||!relative?'index.html':'');
  const result=await ask(tab,path);
  if(result.error)return new Response('Preview unavailable',{status:503});
  if(result.removed)return new Response(null,{status:404});
  let bytes=result.bytes;
  const ext=path.split('.').pop().toLowerCase();
  if(!bytes){
    const live=new URL(url.origin+'/'+relative+url.search);
    if(live.origin!==url.origin || live.pathname.startsWith(root))return new Response(null,{status:404});
    const r=await fetch(live,{cache:'no-store'});
    if(!r.ok || ext!=='html')return r;
    bytes=await r.arrayBuffer();
  }
  if(ext==='html'){
    // Keep root-relative site links, frame sources and assets in this preview.
    bytes=new TextDecoder().decode(bytes).replace(/(\b(?:src|href|action)\s*=\s*["'])\/(?!\/|api\/|preview\/)/gi,
      (_,start)=>start+prefix);
  }
  return new Response(bytes,{headers:{'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'private, no-store',
    'Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}});
}
self.addEventListener('fetch', e=>{
  const url=new URL(e.request.url);
  if(url.origin===self.location.origin && url.pathname.startsWith(root) && e.request.method==='GET')
    e.respondWith(serve(e.request,url).catch(()=>new Response('Preview unavailable',{status:503})));
});
