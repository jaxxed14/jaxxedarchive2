import {accountFor, allowed} from '../../moderation/access.mjs';
import {OWNER_UID} from '../../ink-riot/arena.mjs';
import {store} from './store.mjs';
export {ReleaseCalendar} from './scheduler.mjs';

const calendar=env=>env.RELEASES.get(env.RELEASES.idFromName('site'));
export async function serve(request, env, verify = accountFor, read = fetch) {
  if(request.method==='GET' && new URL(request.url).pathname==='/season'){
    return calendar(env).fetch('https://calendar.internal/season');
  }
  const origin = request.headers.get('Origin');
  if (!allowed.has(origin)) return new Response(null,{status:403});
  const headers = {'Access-Control-Allow-Origin':origin, 'Vary':'Origin', 'Cache-Control':'private, no-store',
    'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'Authorization',
    'Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
  const empty = status => new Response(null,{status,headers});
  if (request.method==='OPTIONS') return empty(204);
  const path = new URL(request.url).pathname;
  if (request.method!=='POST' || !/^\/(calendar|catalog|[a-f0-9]{32}\/\d{1,5})$/.test(path)) return empty(404);
  try {
    const user = await verify(request.headers.get('Authorization')||'');
    if (user?.uid !== OWNER_UID) return empty(403);
  } catch {return empty(403);}
  try {
    if(path==='/calendar'){
      const result=await calendar(env).fetch('https://calendar.internal/manage',{method:'POST',body:await request.text()});
      return new Response(result.body,{status:result.status,headers});
    }
    const drafts=await store(env,read);
    if(path==='/catalog')return Response.json(await drafts.catalog(),{headers});
    const bytes=await drafts.bytes(path);
    headers['Content-Type']='application/octet-stream';
    return new Response(bytes,{headers});
  }catch{return empty(503);}
}
export default {fetch(request,env){return serve(request,env);}};
