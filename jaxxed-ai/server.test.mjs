// Run from the repo root with node --test jaxxed-ai/server.test.mjs (Node 24).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {ai,ask,answer,discard,draft,everyone,log,chats,history,inbox,remove,setup,OWNER} from './server.mjs';
function database() {
  const sql = new DatabaseSync(':memory:');
  const db = {sql,prepare(query) {
    let args=[];
    const stmt=()=>sql.prepare(query);
    return {bind(...a){ args=a;return this; },async first(key){const row=stmt().get(...args);return key?row?.[key]:row||null;},async run(){return stmt().run(...args);},async all(){return {results:stmt().all(...args)};}};
  },async batch(list){for(const s of list)await s.run();return [];}};
  return db;
}
const a={uid:'a',name:'Alex'}, b={uid:'b',name:'Bob'}, now=1780000000000;
test('ask, wait, answer, ask again',async()=>{
  const db=database();await setup(db);
  assert.equal((await ask(db,a,'chat111','  hi  ',now)).id,1);
  assert.equal((await ask(db,a,'chat111','again',now)).status,409);
  assert.equal((await history(db,'a','chat111')).waiting,true);
  assert.equal((await answer(db,'a','chat111','Hello!',now+1)).id,2);
  assert.equal((await answer(db,'a','chat111','twice',now+2)).status,409);
  const h=await history(db,'a','chat111');
  assert.equal(h.waiting,false);
  assert.deepEqual(h.messages.map(m=>[m.role,m.text]),[['user','hi'],['ai','Hello!']]);
  assert.equal((await history(db,'a','chat111',1)).messages.length,1);
  assert.equal((await history(db,'b','chat111')).messages.length,0);
  assert.equal((await ask(db,a,'chat111','more',now+3)).id,3);
});
test('input checks, open chat cap and hourly cap',async()=>{
  const db=database();await setup(db);
  assert.equal((await ask(db,a,'chat111','   ',now)).status,400);
  assert.equal((await ask(db,a,'Bad Id!','x',now)).status,400);
  assert.equal((await ask(db,a,'chat111','x'.repeat(5000),now)).id,1);
  assert.equal((await history(db,'a','chat111')).messages[0].text.length,1000);
  await ask(db,a,'chat222','q',now);await ask(db,a,'chat333','q',now);
  assert.equal((await ask(db,a,'chat444','q',now)).status,409);
  const db2=database();await setup(db2);
  for(let i=0;i<30;i++){await ask(db2,b,'chat111','q',now);await answer(db2,'b','chat111','a',now);}
  assert.equal((await ask(db2,b,'chat111','q',now)).status,429);
  assert.equal((await ask(db2,b,'chat111','q',now+3600001)).id!==undefined,true);
});
test('chat list shows own chats newest first, and delete only touches your own',async()=>{
  const db=database();await setup(db);
  await ask(db,a,'chat111','first question',now);await answer(db,'a','chat111','ok',now+1);
  await ask(db,a,'chat222','second question',now+2);
  await ask(db,b,'chat333','bobs question',now+3);
  const list=(await chats(db,'a')).chats;
  assert.deepEqual(list.map(c=>[c.chat,c.title,c.waiting]),[['chat222','second question',true],['chat111','first question',false]]);
  assert.equal(list[1].at,now+1);
  await remove(db,'b','chat111');
  assert.equal((await chats(db,'a')).chats.length,2);
  await remove(db,'a','chat111');
  assert.deepEqual((await chats(db,'a')).chats.map(c=>c.chat),['chat222']);
  assert.equal((await chats(db,'b')).chats.length,1);
});
test('inbox lists waiting chats oldest first with context',async()=>{
  const db=database();await setup(db);
  await ask(db,a,'chat111','first',now);await ask(db,b,'chat222','second',now+1);
  await answer(db,'a','chat111','done',now+2);
  let {chats}=await inbox(db);
  assert.deepEqual(chats.map(c=>c.name),['Bob']);
  await ask(db,a,'chat111','third',now+3);
  chats=(await inbox(db)).chats;
  assert.deepEqual(chats.map(c=>c.name),['Bob','Alex']);
  assert.deepEqual(chats[1].messages.map(m=>m.text),['first','done','third']);
});
test('inbox and answer actions are limited to one account',async()=>{
  const db=database();await setup(db);
  await ask(db,a,'chat111','hi',now);
  const tok=id=>'x.'+Buffer.from(JSON.stringify({sub:id,aud:'jaxxedarchive',iss:'https://securetoken.google.com/jaxxedarchive',auth_time:100})).toString('base64url')+'.x';
  const real=globalThis.fetch;
  async function call(action,id,body){
    globalThis.fetch=async url=>String(url).includes('accounts:lookup')
      ?Response.json({users:[{localId:id,email:id.slice(0,8)+'@players.inkriot.example',displayName:id}]}):Response.json(null);
    return ai({env:{RNG:db,ACCESS:accessDb()},request:new Request('https://jaxxedarchive.pages.dev/api/ai?action='+action,
      {method:'POST',headers:{Authorization:'Bearer '+tok(id),Origin:'https://jaxxedarchive.com'},body:JSON.stringify(body)})});
  }
  try{
    assert.equal((await call('inbox','a',{})).status,400);
    assert.equal((await call('answer','a',{uid:'a',chat:'chat111',text:'me'})).status,400);
    assert.equal((await history(db,'a','chat111')).waiting,true);
    const r=await call('inbox',OWNER,{});assert.equal((await r.json()).chats.length,1);
    assert.equal((await call('answer',OWNER,{uid:'a',chat:'chat111',text:'Hi there'})).status,200);
    assert.equal((await history(db,'a','chat111')).waiting,false);
    assert.equal((await call('everyone','a',{})).status,400);
    assert.equal((await call('log','a',{uid:'a',chat:'chat111'})).status,400);
    const all=await (await call('everyone',OWNER,{})).json();
    assert.deepEqual(all.users.map(u=>[u.uid,u.chats.map(c=>c.chat)]),[['a',['chat111']]]);
    assert.deepEqual((await (await call('log',OWNER,{uid:'a',chat:'chat111'})).json()).messages.map(m=>m.text),['hi','Hi there']);
    assert.equal((await call('draft','a',{uid:'a',chat:'chat111'})).status,400);
    assert.equal((await call('draft',OWNER,{uid:'a',chat:'chat111'})).status,503);   // no AI binding in this test environment
    assert.equal((await call('discard','a',{uid:'a',chat:'chat111'})).status,400);
    assert.equal((await history(db,'a','chat111')).messages.length,2);
    assert.equal((await call('discard',OWNER,{uid:'a',chat:'chat111'})).status,200);
    assert.equal((await history(db,'a','chat111')).messages.length,0);
    assert.equal((await call('ask','guest1',{chat:'chat999',text:'hello'})).status,200);
  }finally{globalThis.fetch=real;}
});
function accessDb(){
  const sql=new DatabaseSync(':memory:');
  sql.exec(`CREATE TABLE settings(id INTEGER PRIMARY KEY,salt TEXT);INSERT INTO settings VALUES(1,'s');
    CREATE TABLE visits(network TEXT,uid TEXT,seen INTEGER);
    CREATE TABLE review_accounts(uid TEXT PRIMARY KEY,created INTEGER);`);
  return {prepare(q){const s=sql.prepare(q);let args=[];return {bind(...a){args=a;return this;},async first(k){const r=s.get(...args);return k?r?.[k]:r||null;},async run(){return s.run(...args);},async all(){return {results:s.all(...args)};}};}};
}

test('AI draft: uses the conversation, needs a waiting question, and reports limits',async()=>{
  const db=database();await setup(db);
  await ask(db,a,'chat111','What is 2+2?',now);await answer(db,'a','chat111','4',now+1);await ask(db,a,'chat111','and 3+3?',now+2);
  let seen;
  const fake=r=>({run:async(model,input)=>{seen={model,input};if(r instanceof Error)throw r;return r;}});
  assert.equal((await draft(db,null,'a','chat111')).status,503);
  assert.equal((await draft(db,fake({response:'x'}),'a','bad chat')).status,400);
  const ok=await draft(db,fake({response:'  6  '}),'a','chat111');
  assert.equal(ok.text,'6');
  assert.deepEqual(seen.input.messages.map(m=>m.role),['system','user','assistant','user']);
  assert.equal(seen.input.messages[3].content,'and 3+3?');
  assert.equal((await draft(db,fake({response:''}),'a','chat111')).status,502);
  assert.equal((await draft(db,fake(new Error('4006: you have used up your daily free allocation of 10,000 neurons')),'a','chat111')).status,429);
  assert.equal((await draft(db,fake(new Error('boom')),'a','chat111')).status,502);
  await answer(db,'a','chat111','6',now+3);
  assert.equal((await draft(db,fake({response:'x'}),'a','chat111')).status,409);
});
