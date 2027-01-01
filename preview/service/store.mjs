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
    return r.text();
  };
  return {
    async catalog(){
      const queue=JSON.parse(await file('queue.json'));
      return Promise.all(queue.map(async entry=>JSON.parse(decoder.decode(await open(entry,'update')))));
    },
    async bytes(path){
      return open(await file('packs'+path+'.jwe'),path);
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
