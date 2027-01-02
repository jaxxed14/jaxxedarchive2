import {validPath} from '../releases.mjs';
import {compactDecrypt, CompactEncrypt, importJWK} from 'jose';
const repo = 'https://raw.githubusercontent.com/jaxxed14/jaxxedarchive2/preview/preview/';
const decoder = new TextDecoder();

export async function store(env,read=fetch) {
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
    return r;
  };
  // Cache only within this request or calendar job. Old queue snapshots can
  // still reach the Worker while GitHub refreshes its raw content cache.
  let pending;
  async function load(){
    const queue=await (await file('queue.json')).json();
    return Promise.all(queue.map(async entry=>typeof entry==='string'
      ? JSON.parse(decoder.decode(await open(entry,'update'))) : entry));
  }
  const catalog=()=>pending??=load();
  return {
    catalog,
    async bytes(path){
      const match=/^\/([a-f0-9]{32})\/(\d{1,5})$/.exec(path);
      if(!match)throw Error('Invalid preview request');
      const [,id,index]=match;
      const item=(await catalog()).find(u=>u.id===id)?.files[index];
      if(!item?.after||!validPath(item.path))throw Error('Unknown draft');
      const name='packs/'+id+'/'+item.path.split('/').map(encodeURIComponent).join('/');
      const response=await read(repo+name,{redirect:'manual',cache:'no-store',signal:AbortSignal.timeout(15000)});
      if(response.status===404)return open(await (await file('packs'+path+'.jwe')).text(),path);
      if(!response.ok)throw Error('Preview unavailable');
      return new Uint8Array(await response.arrayBuffer());
    },
    async seal(id,token){
      const {kty,n,e}=JSON.parse(env.PREVIEW_KEY);
      const publicKey=await importJWK({kty,n,e},'RSA-OAEP-256');
      return new CompactEncrypt(new TextEncoder().encode(token))
        .setProtectedHeader({alg:'RSA-OAEP-256',enc:'A256GCM',kid:'schedule/'+id}).encrypt(publicKey);
    },
    async token(job){
      return decoder.decode(await open(job.sealed,'schedule/'+job.id));
    }
  };
}
