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
  let base='/', status=document.getElementById('summary');
  const bar=document.querySelector('nav');
  const setPage=path=>{frame.src=base+path+'?v='+Date.now();};
  const show=()=>{
    if(!JXAccount.isOwner())return;
    bar.hidden=false;
    document.body.appendChild(frame);
    setPage('archive/');
  };
  for(const button of bar.querySelectorAll('button')){
    button.onclick=()=>{
      if(button.dataset.path==='log'){
        const open=()=>frame.contentDocument?.querySelector('.jx-cl-btn')?.click();
        if(frame.contentDocument?.querySelector('.jx-cl-btn'))open();
        else {frame.addEventListener('load',open,{once:true});setPage('archive/');}
      }else setPage(button.dataset.path);
    };
  }
  try {
    const pending=await catalog(user);
    const selected=new URLSearchParams(location.hash.slice(1)).get('updates')?.split(',');
    const changes=selected?pending.filter(u=>selected.includes(u.id)):pending;
    if(selected && changes.length!==selected.length)throw Error('Selections changed. Refresh the admin panel.');
    if(changes.length)base=await Promise.race([
      mount(user,compose(changes)),
      new Promise((_,reject)=>setTimeout(()=>reject(Error('Preview did not start. Reload this tab.')),12000))
    ]);
    status.textContent=changes.length?changes.length+' staged':'Preview';
    status.title=changes.map(u=>u.title).join(', ');
  } catch(e) {
    status.textContent='Live files only';
    status.title=e.message;
  }
  show();
}
