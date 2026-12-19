import {DurableObject} from 'cloudflare:workers';
import {allowed, accountFor} from '../moderation/access.mjs';
const owner='NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
const folder='https://api.github.com/repos/jaxxed14/jaxxedarchive2/contents/flashes/';
const max=1024*1024;
async function read(path,token){
  const r=await fetch('https://jaxxedarchive-default-rtdb.firebaseio.com/'+path+'.json?auth='+encodeURIComponent(token),
    {redirect:'manual',signal:AbortSignal.timeout(6000)});
  if(!r.ok)throw Error();
  return r.json();
}
function imageType(data){
  const prefix=Array.from(data.slice(0,12),b=>b.toString(16).padStart(2,'0')).join('');
  if(prefix.startsWith('89504e470d0a1a0a'))return 'png';
  if(prefix.startsWith('ffd8ff'))return 'jpg';
  if(/^47494638(37|39)61/.test(prefix))return 'gif';
  if(/^52494646........57454250/.test(prefix))return 'webp';
  return null;
}
export default {
  async fetch(request,env){
    const origin=request.headers.get('Origin');
    if(!allowed.has(origin))return new Response(null,{status:403});
    const headers={'Access-Control-Allow-Origin':origin,'Vary':'Origin','Cache-Control':'no-store',
      'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Authorization,Content-Type'};
    const reply=(status,body)=>Response.json(body,{status,headers});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    const url=new URL(request.url);
    if(request.method!=='POST'||!['/upload','/sync','/status'].includes(url.pathname))return reply(404,{});
    try {
      const auth=request.headers.get('Authorization')||'';
      const user=await accountFor(auth);
      if(!user)return reply(401,{});
      const token=auth.slice(7);
      const room=env.UPLOADS.get(env.UPLOADS.idFromName('flash'));
      if(url.pathname==='/sync'){
        if(user.uid!==owner)return reply(403,{});
        // Only accept the value already saved by the owner, never a client-supplied GitHub token.
        const saved=await read('secrets/account/github',token);
        if(typeof saved!=='string'||!saved.trim())return reply(409,{});
        await room.save(saved.trim());
        return reply(200,{ok:true});
      }
      if(user.uid!==owner){
        const [admin,locked,ban]=await Promise.all(['admins/'+user.uid,'adminPanelLocked','bans/'+user.uid].map(p=>read(p,token)));
        if(admin!==true||locked===true||ban)return reply(403,{});
      }
      if(url.pathname==='/status')return reply(200,{ready:await room.ready()});
      const name=url.searchParams.get('name')||'';
      if(!/^[\p{L}\p{N}_'-][\p{L}\p{N} ._'-]{0,69}\.(png|jpe?g|webp|gif)$/iu.test(name))return reply(400,{});
      const size=Number(request.headers.get('Content-Length'));
      if(!(size>0&&size<=max))return reply(413,{});
      const bytes=new Uint8Array(await request.arrayBuffer());
      if(bytes.length!==size||imageType(bytes)!==name.split('.').pop().toLowerCase().replace('jpeg','jpg'))return reply(415,{});
      const status=await room.upload(user.uid,name,bytes);
      return reply(status,{ok:status===201});
    }catch{return reply(503,{})}
  }
};

export class FlashUploads extends DurableObject {
  async save(value){
    await this.ctx.storage.put('ownerKey',value);
  }
  async ready(){
    return !!(await this.ctx.storage.get('ownerKey')||this.env.INITIAL_KEY);
  }
  async upload(uid,name,bytes){
    const token=await this.ctx.storage.get('ownerKey')||this.env.INITIAL_KEY;
    if(!token)return 503;
    const slot='last:'+uid,now=Date.now();
    const accepted=await this.ctx.storage.transaction(async tx=>{
      if(now-(await tx.get(slot)||0)<5000)return false;
      await tx.put(slot,now);
      return true;
    });
    if(!accepted)return 429;
    let raw='';
    for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192));
    // No SHA, client-controlled path, branch, or commit options. GitHub rejects overwrites.
    const res=await fetch(folder+encodeURIComponent(name),{
      method:'PUT',redirect:'manual',signal:AbortSignal.timeout(20000),
      headers:{Authorization:'Bearer '+token,'User-Agent':'JaxxedArchive-Flash','Content-Type':'application/json',Accept:'application/vnd.github+json'},
      body:JSON.stringify({message:'Add flash picture '+name,branch:'main',content:btoa(raw)})
    });
    if(res.status===201)return 201;
    if([409,422].includes(res.status))return 409;
    return 502;
  }
}
