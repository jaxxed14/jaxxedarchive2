import {catalog,compose,draft} from './releases.mjs';

async function mount(user,plan) {
  if(!navigator.serviceWorker)throw Error('Previewing files requires service worker support.');
  const reg=await navigator.serviceWorker.register('/preview/sw.js',{scope:'/preview/run/',updateViaCache:'none'});
  const sw=reg.installing || reg.waiting || reg.active;
  if(sw.state!=='activated')await new Promise((resolve,reject)=>{
    sw.addEventListener('statechange',()=>{
      if(sw.state==='activated')resolve();
      if(sw.state==='redundant')reject(Error('Preview could not start.'));
    });
  });
  const channel=new MessageChannel();
  const id=await new Promise(resolve=>{
    channel.port1.onmessage=e=>{channel.port1.close();resolve(e.data);};
    sw.postMessage('preview-id',[channel.port2]);
  });
  navigator.serviceWorker.addEventListener('message',async e=>{
    if(e.source!==reg.active || e.data?.type!=='preview-read' || !e.ports[0])return;
    const port=e.ports[0];
    if(!JXAccount.isOwner())return port.postMessage({error:true});
    const file=plan.get(e.data.path);
    if(!file)return port.postMessage({});
    if(!file.after)return port.postMessage({removed:true});
    try {
      const bytes=await draft(user,file);
      if(JXAccount.isOwner())return port.postMessage({bytes},[bytes]);
    }catch{}
    port.postMessage({error:true});
  });
  return '/preview/run/'+id+'/';
}

export async function openPreview(user,frame) {
  let base='/';
  try {
    const pending=await catalog(user);
    const selected=new URLSearchParams(location.hash.slice(1)).get('updates')?.split(',');
    if(selected&&!selected.includes('season'))delete window.__jxPreview;
    const files=selected?.filter(id=>id!=='season');
    const changes=files?pending.filter(u=>files.includes(u.id)):pending;
    if(files && changes.length!==files.length)throw Error('Selections changed. Refresh the admin panel.');
    if(changes.length)base=await Promise.race([
      mount(user,compose(changes)),
      new Promise((_,reject)=>setTimeout(()=>reject(Error('Preview did not start. Reload this tab.')),12000))
    ]);
  } catch(e) {
    const warning=document.getElementById('warning');
    warning.textContent=(window.__jxPreview?'Theme preview is active. Other files are from the live site. ':'Showing live files. ')+e.message;
    warning.hidden=false;
  }
  if(!JXAccount.isOwner())return;
  // The menu's Refresh action saves its URL before reloading the tab. A new
  // service worker client has a different preview root, so rebase that URL.
  try {
    const resume=JSON.parse(sessionStorage.getItem('jxResume'));
    if(resume?.url){
      const url=new URL(resume.url,location.href);
      if(url.origin===location.origin){
        url.pathname=base+url.pathname.replace(/^\/(?:preview\/run\/[^/]+\/)?/,'');
        sessionStorage.setItem('jxResume',JSON.stringify({...resume,url:url.href}));
      }
    }
  } catch { /* The homepage also works without session storage. */ }
  // The homepage owns the site's navigation. Let it load the menu and admin
  // panel relative to the same preview root, including any selected updates.
  frame.src=base+'?v='+Date.now();
  frame.addEventListener('load',()=>frame.contentWindow?.focus(),{once:true});
  document.body.appendChild(frame);
}
