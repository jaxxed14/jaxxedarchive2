import {accountFor, allowed} from '../../moderation/access.mjs';
import {OWNER_UID} from '../../ink-riot/arena.mjs';
import {compactDecrypt, importJWK} from 'jose';

const repo = 'https://raw.githubusercontent.com/jaxxed14/jaxxedarchive2/preview/preview/';
const decoder = new TextDecoder();

export async function serve(request, env, verify = accountFor, read = fetch) {
  const origin = request.headers.get('Origin');
  if (!allowed.has(origin)) return new Response(null,{status:403});
  const headers = {'Access-Control-Allow-Origin':origin, 'Vary':'Origin', 'Cache-Control':'private, no-store',
    'Access-Control-Allow-Methods':'POST', 'Access-Control-Allow-Headers':'Authorization',
    'Content-Type':'application/json','X-Content-Type-Options':'nosniff'};
  const empty = status => new Response(null,{status,headers});
  if (request.method==='OPTIONS') return empty(204);
  const path = new URL(request.url).pathname;
  if (request.method!=='POST' || !/^\/(catalog|[a-f0-9]{32}\/\d{1,5})$/.test(path)) return empty(404);
  try {
    const user = await verify(request.headers.get('Authorization')||'');
    if (user?.uid !== OWNER_UID) return empty(403);
  } catch {return empty(403);}
  try {
    const key = await importJWK(JSON.parse(env.PREVIEW_KEY),'RSA-OAEP-256');
    async function open(jwe, label) {
      const result = await compactDecrypt(jwe,key,{
        keyManagementAlgorithms:['RSA-OAEP-256'],contentEncryptionAlgorithms:['A256GCM']
      });
      if(result.protectedHeader.kid!==label) throw Error('Update mismatch');
      return result.plaintext;
    }
    const file = async name => {
      // Workers at our compatibility date only allow manual or follow.
      // Leave redirects unfollowed so the status check rejects them.
      const r=await read(repo+name,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(!r.ok)throw Error('Preview unavailable');
      return r.text();
    };
    if(path==='/catalog') {
      const queue=JSON.parse(await file('queue.json'));
      const updates=await Promise.all(queue.map(async entry=>JSON.parse(decoder.decode(await open(entry,'update')))));
      return Response.json(updates,{headers});
    }
    const bytes=await open(await file('packs'+path+'.jwe'),path);
    headers['Content-Type']='application/octet-stream';
    return new Response(bytes,{headers});
  }catch{return empty(503);}
}
export default {fetch(request,env){return serve(request,env);}};
