const service = 'https://jaxxed-updates.jaxxed4rea1-business.workers.dev/';
const receipt = 'preview/published.json';
const validId = id => /^[a-f0-9]{32}$/.test(id);
export const validPath = path => typeof path==='string' && path.length<=500 &&
  !/^(preview|functions|realtime|moderation|flash-upload|\.github)(\/|$)/i.test(path) &&
  !/(^|\/)(CNAME|wrangler\..*|_headers|_redirects|_worker\.js|.*\.(pem|key|env))$/i.test(path) &&
  path.split('/').every(p=>/^[^./\\?#%\x00-\x1f][^/\\?#%\x00-\x1f]*$/.test(p));

async function read(user,path) {
  const token=await user.getIdToken();
  const response=await fetch(service+path,{method:'POST',headers:{Authorization:'Bearer '+token},
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)});
  if (!response.ok) throw Error(response.status===403?'Sign in with the owner account.':'Could not load the private updates. Try refreshing.');
  return response;
}
export async function catalog(user) {
  const [updates,live]=await Promise.all([
    read(user,'catalog').then(r=>r.json()),
    fetch('/preview/published.json?v='+Date.now(),{cache:'no-store'}).then(r=>r.json())
  ]);
  const seen=new Set(live);
  for(const u of updates){
    if(!validId(u.id)||typeof u.title!=='string'||!u.files.length||!u.requires.every(validId))throw Error('Invalid preview metadata.');
    for(const f of u.files)if(!validPath(f.path)||![f.before,f.after].every(s=>s===null||/^[a-f0-9]{40}$/.test(s)))throw Error('Invalid preview path or revision.');
  }
  return updates.filter(u=>!seen.has(u.id)).map(u=>({...u,requires:u.requires.filter(id=>!seen.has(id))}));
}

// Compose in staging order. Selecting a later edit never silently discards
// a previously selected edit to the same page.
export function compose(updates) {
  const plan=new Map(),chosen=new Set();
  for (const u of updates) {
    if(!u.requires.every(id=>chosen.has(id)))throw Error('Select the required earlier updates for '+u.title+'.');
    u.files.forEach((f,i)=>{
      const prior=plan.get(f.path);
      if(prior && prior.after!==f.before)throw Error('Conflicting updates to '+f.path+'. Refresh or ask Codex to rebase them.');
      plan.set(f.path,{...f,before:prior?prior.before:f.before,source:u.id+'/'+i});
    });
    chosen.add(u.id);
  }
  return plan;
}
export async function draft(user,file) {
  return checkBytes(file,await (await read(user,file.source)).arrayBuffer());
}
export async function checkBytes(file,bytes) {
  const header=new TextEncoder().encode('blob '+bytes.byteLength+'\0');
  const blob=await new Blob([header,bytes]).arrayBuffer();
  const digest=await crypto.subtle.digest('SHA-1',blob);
  const sha=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  if(sha!==file.after)throw Error('Preview file changed. Reload before publishing.');
  return bytes;
}
function base64(bytes) {
  const data=new Uint8Array(bytes);
  let s='';
  for(let i=0;i<data.length;i+=8192)s+=String.fromCharCode(...data.subarray(i,i+8192));
  return btoa(s);
}
export function github(token,active,server=false) {
  return async(path,method='GET',body)=>{
    if(!active())throw Error('The owner session changed.');
    const r=await fetch('https://api.github.com/repos/jaxxed14/jaxxedarchive2'+path,{
      method,headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
        ...(server?{'User-Agent':'JaxxedArchive-Releases'}:{})},
      body:body?JSON.stringify(body):undefined,cache:'no-store',redirect:server?'manual':'error',signal:AbortSignal.timeout(60000)
    });
    if(!r.ok) {
      if([401,403].includes(r.status))throw Error('Check the saved GitHub key and its Contents read and write permission.');
      if([409,422].includes(r.status))throw Error('GitHub rejected the change. Refresh to check for newer edits.');
      throw Error('GitHub returned '+r.status+'. Refresh before retrying.');
    }
    return r.json();
  };
}
export async function publish(updates,api,load,status) {
  if(!updates.length)throw Error('Select at least one update.');
  const plan=compose(updates);
  const head=(await api('/git/ref/heads/main')).object.sha;
  const root=(await api('/git/commits/'+head)).tree.sha;
  const cache=new Map();
  async function lookup(path) {
    let current={sha:root,type:'tree'};
    for(const part of path.split('/')){
      if(!current)return null;
      if(current.type!=='tree')throw Error('A file blocks the folder for '+path);
      if(!cache.has(current.sha)){
        const result=await api('/git/trees/'+current.sha);
        if(result.truncated)throw Error('Cannot safely check all live files.');
        cache.set(current.sha,result.tree);
      }
      current=cache.get(current.sha).find(item=>item.path===part);
    }
    return current || null;
  }
  const journal=await lookup(receipt);
  if(!journal)throw Error('Missing release history. Refresh the panel.');
  const released=JSON.parse(atob((await api('/git/blobs/'+journal.sha)).content));
  if(updates.some(u=>released.includes(u.id)))throw Error('Already published. Refresh after the site finishes updating.');
  for(const f of plan.values()){
    const previous=await lookup(f.path);
    if(!validPath(f.path) || (previous?.sha||null)!==f.before || (previous && previous.mode!=='100644'))
      throw Error('Live file changed: '+f.path+'. Ask Codex to refresh this update.');
  }
  // Read and verify every selected file privately before creating public Git objects.
  const changes=[];
  for(const f of plan.values()){
    if(f.before===f.after)continue;
    status('Checking '+f.path+'…');
    changes.push({path:f.path,mode:'100644',type:'blob',sha:f.after,bytes:f.after?await load(f):null});
  }
  for(const f of changes){
    if(f.bytes){
      status('Publishing '+f.path+'…');
      const blob=await api('/git/blobs','POST',{content:base64(f.bytes),encoding:'base64'});
      if(blob.sha!==f.sha)throw Error('GitHub returned a different file. Publication stopped.');
    }
    delete f.bytes;
  }
  changes.push({path:receipt,mode:'100644',type:'blob',content:JSON.stringify([...released,...updates.map(u=>u.id)])+'\n'});
  const tree=await api('/git/trees','POST',{base_tree:root,tree:changes});
  const commit=await api('/git/commits','POST',{message:'Publish '+updates.map(u=>u.title).join(', '),tree:tree.sha,parents:[head]});
  await api('/git/refs/heads/main','PATCH',{sha:commit.sha,force:false});
  return commit.sha;
}
