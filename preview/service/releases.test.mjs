import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,exportJWK} from 'jose';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync, symlinkSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {serve} from './worker.mjs';
import {OWNER_UID} from '../../ink-riot/arena.mjs';
import {compose,draft,publish,validPath} from '../releases.mjs';

test('empty preview queue loads in Workers and redirects fail closed',async()=>{
  const keys=await generateKeyPair('RSA-OAEP-256',{extractable:true});
  const env={PREVIEW_KEY:JSON.stringify(await exportJWK(keys.privateKey))};
  const request=new Request('https://test.invalid/catalog',{method:'POST',headers:{Origin:'https://jaxxedarchive.com'}});
  const call=response=>serve(request,env,async()=>({uid:OWNER_UID}),async(url,options)=>{
    assert.equal(options.redirect,'manual');
    return response;
  });
  const empty=await call(Response.json([]));
  assert.equal(empty.status,200);
  assert.deepEqual(await empty.json(),[]);
  assert.equal((await call(Response.redirect('https://example.org/'))).status,503);
});

test('a staging commit has no plaintext or private parents and the owner recovers exact bytes',async t=>{
  const cwd=mkdtempSync(join(tmpdir(),'preview-test-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const run=(cmd,...args)=>execFileSync(cmd,args,{cwd}).toString().trim();
  const git=(...args)=>run('git',...args);
  const write=(name,data)=>writeFileSync(join(cwd,name),data);
  git('init','-q');git('config','user.email','test@example.org');git('config','user.name','test');
  mkdirSync(join(cwd,'preview/service'),{recursive:true});
  write('preview/queue.json','[]');write('index.html','old');write('remove.txt','old');
  git('add','.');git('commit','-qm','Public baseline');
  const head=git('rev-parse','HEAD');git('update-ref','refs/remotes/origin/preview',head);
  write('index.html','Upcoming menu');write('cover.png',Buffer.from([0,255,100,1]));
  git('rm','-q','remove.txt');git('add','.');git('commit','-qm','Unreleased title');
  const source=git('rev-parse','HEAD');
  const keys=await generateKeyPair('RSA-OAEP-256',{extractable:true});
  write('preview/service/recipient.json',JSON.stringify(await exportJWK(keys.publicKey)));
  for(const name of ['stage.mjs','../releases.mjs'])copyFileSync(new URL(name,import.meta.url),join(cwd,'preview/service',name));
  symlinkSync(fileURLToPath(new URL('node_modules',import.meta.url)),join(cwd,'preview/service/node_modules'),'dir');
  const log=run(process.execPath,'preview/service/stage.mjs',source,'Unreleased title');
  const sealed=log.match(/sealed commit ([a-f0-9]{40})/)[1];
  assert.equal(git('rev-parse',sealed+'^'),head);
  assert.doesNotMatch(git('diff',head,sealed),/Upcoming menu|Unreleased title|cover.png/);
  const env={PREVIEW_KEY:JSON.stringify(await exportJWK(keys.privateKey))};
  const call=(path,uid=OWNER_UID)=>serve(new Request('https://test.invalid/'+path,{method:'POST',headers:{Origin:'https://jaxxedarchive.com'}}),
    env,async()=>({uid}),async url=>new Response(git('show',sealed+':preview/'+url.split('/preview/preview/')[1])));
  assert.equal((await call('catalog','admin')).status,403);
  const [update]=await (await call('catalog')).json();
  assert.equal(update.title,'Unreleased title');
  const files=compose([update]);assert.equal(files.get('remove.txt').after,null);
  assert.equal((await call(files.get('index.html').source,'someone')).status,403);
  const previous=globalThis.fetch;
  try{
    globalThis.fetch=url=>call(url.split('.dev/')[1]);
    const binary=await draft({getIdToken:async()=>''},files.get('cover.png'));
    assert.deepEqual([...new Uint8Array(binary)],[0,255,100,1]);
    const html=await draft({getIdToken:async()=>''},files.get('index.html'));
    assert.equal(new TextDecoder().decode(html),'Upcoming menu');
  }finally{globalThis.fetch=previous;}
});

test('newer live edits stop publication before any GitHub write',async()=>{
  const update={id:'1',requires:[],files:[{path:'index.html',before:'a',after:'b'}]};
  const mock={
    '/git/ref/heads/main':{object:{sha:'start'}},'/git/commits/start':{tree:{sha:'root'}},
    '/git/trees/root':{tree:[{path:'preview',type:'tree',sha:'p'},{path:'index.html',mode:'100644',sha:'newer'}]},
    '/git/trees/p':{tree:[{path:'published.json',sha:'history'}]},'/git/blobs/history':{content:'W10='}
  };
  await assert.rejects(publish([update],async (path,method)=>{assert(!method);return mock[path];}),/Live file changed/);
});
test('shared files must form one sequence, with all declared dependencies selected',()=>{
  const f=(id,before,after,requires=[])=>({id,requires,files:[{path:'shared/index.html',before,after}]});
  assert.throws(()=>compose([f('b','1','2',['a'])]),/required earlier/);
  assert.throws(()=>compose([f('a','1','2'),f('b','1','3')]),/Conflicting/);
  const file=compose([f('a','1','2'),f('b','2','3',['a'])]).get('shared/index.html');
  assert.equal(file.before,'1');assert.equal(file.after,'3');
  for(const path of ['../index.html','.github/workflows/test.yml','game/../index.html','preview/published.json','game/.env','keys.pem'])assert(!validPath(path));
});
