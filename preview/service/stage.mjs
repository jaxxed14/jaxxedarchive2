// Create a ciphertext-only commit parented to origin/preview. Never push the
// source commit or merge the public branch into main to publish an update.
import {CompactEncrypt, importJWK} from 'jose';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {validPath} from '../releases.mjs';
const [revision,title,...requires]=process.argv.slice(2);
if(!revision || !title?.trim() || title.length>100 || requires.some(x=>!/^[a-f0-9]{32}$/.test(x)))
  throw Error('Usage: node preview/service/stage.mjs <local commit> "Title" [required update IDs...]');
const opts={maxBuffer:32*1024*1024};
const git=(...args)=>execFileSync('git',args,opts).toString().trim();
const root=git('rev-parse','--show-toplevel');
process.chdir(root);
const commit=git('rev-parse','--verify','--end-of-options',revision+'^{commit}');
const parent=git('rev-parse','origin/preview');
const queue=JSON.parse(git('show',parent+':preview/queue.json'));
const publicKey=JSON.parse(readFileSync(new URL('./recipient.json',import.meta.url)));
const key=await importJWK(publicKey,'RSA-OAEP-256');
const encrypt=(bytes,kid)=>new CompactEncrypt(bytes).setProtectedHeader({alg:'RSA-OAEP-256',enc:'A256GCM',kid}).encrypt(key);
const diff=git('diff','--raw','--no-abbrev','--no-renames','-z',commit+'^',commit,'--').split('\0');
const id=randomBytes(16).toString('hex');
const files=[],entries=[];
function add(path,text) {
  const sha=execFileSync('git',['hash-object','-w','--stdin'],{input:text}).toString().trim();
  entries.push('100644 blob '+sha+'\t'+path+'\n');
}
for(let i=0;i<diff.length-1;i+=2){
  const path=diff[i+1];
  const [oldMode,newMode,a,b]=diff[i].slice(1).split(' ');
  if(!validPath(path)||[oldMode,newMode].some(m=>!['100644','000000'].includes(m)))throw Error('Unsupported site file: '+path);
  const before=oldMode==='000000'?null:a, after=newMode==='000000'?null:b;
  if(after){
    const bytes=execFileSync('git',['cat-file','blob',after],opts);
    if(bytes.length>12*1024*1024)throw Error('File exceeds 12 MiB: '+path);
    const label='/'+id+'/'+files.length;
    add('preview/packs'+label+'.jwe',await encrypt(bytes,label));
  }
  files.push({path,before,after});
}
if(!files.length)throw Error('Empty update');
queue.push(await encrypt(Buffer.from(JSON.stringify({id,title,requires,files})),'update'));
add('preview/queue.json',JSON.stringify(queue)+'\n');
const dir=mkdtempSync(join(tmpdir(),'jx-pack-'));
try{
  opts.env={...process.env,GIT_INDEX_FILE:join(dir,'index')};
  git('read-tree',parent);
  execFileSync('git',['update-index','--index-info'],{...opts,input:entries.join('')});
  const sha=git('commit-tree',git('write-tree'),'-p',parent,'-m','Stage private site update');
  git('branch','staged-'+id,sha);
  console.log('Update ID',id,'·',files.length,'files');
  console.log('Inspect and push only the sealed commit',sha);
  console.log('git push origin staged-'+id+':refs/heads/preview');
}finally{rmSync(dir,{recursive:true,force:true});}
