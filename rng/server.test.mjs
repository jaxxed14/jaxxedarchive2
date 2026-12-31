// Run from the repo root with node --test rng/server.test.mjs (Node 24).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {autoRoll,board,draw,HOUR,OWNER,playerState,rng,setAuto,setup} from './server.mjs';
function database() {
  const sql = new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('schema.sql',import.meta.url),'utf8'));
  return {sql,prepare(query) {
    const stmt=sql.prepare(query);
    let args=[];
    return {bind(...a){ args=a;return this; },async first(key){const row=stmt.get(...args);return key?row?.[key]:row||null;},async run(){return stmt.run(...args);},async all(){return {results:stmt.all(...args)};}};
  }};
}
test('range, precision and 100-digit cap',()=>{
  assert.equal(draw(b=>b.fill(0)), '1'+'0'.repeat(99)+'.000');
  assert.equal(draw(b=>b.set([0,2,0,0,0])), '1.000');
  for(let i=0;i<500;i++) assert.match(draw(),/^[1-9]\d{0,99}\.\d{3}$/);
});
test('simultaneous requests, boundary, independent accounts and top 100',async()=>{
  const db=database(),p={uid:'a',name:'Alex'}, now=1780000000000;
  const results=await Promise.all(Array.from({length:8},()=>playerState(db,p,true,now)));
  assert.equal(results.filter(x=>x.accepted).length,1);
  assert.equal((await playerState(db,p,true,now+HOUR-1)).accepted,false);
  assert.equal((await playerState(db,p,true,now+HOUR)).rolls,2);
  assert.equal((await playerState(db,{uid:'b',name:'Bob'},true,now)).accepted,true);
  for(let i=0;i<102;i++) await playerState(db,{uid:'new'+i,name:'New'+i},true,now+i);
  for(const sort of ['high','low','rolls']) assert.equal((await board(db,sort)).rows.length,100);
  assert.equal((await board(db,'rolls')).rows[0].uid,'a');
});
test('thousandths past safe integer precision, record ties, and crown transfer',async()=>{
  const db=database(),add=db.sql.prepare('INSERT INTO rng_scores(uid,name,value,at) VALUES(?,?,?,?)');
  assert.equal((await board(db,'crown')).champion,null);
  add.run('a','Alex','10000000000000000000.001',1);
  add.run('b','Bob','10000000000000000000.002',2);
  add.run('a','Alex','10000000000000000000.002',3);
  add.run('a','Alex','1.000',4);
  assert.equal((await board(db,'high')).champion,'b');
  assert.equal((await board(db,'low')).rows[0].value,'1.000');
  const state=await playerState(db,{uid:'a'},false);
  assert.equal(state.best,'10000000000000000000.002');
  assert.equal(state.low,'1.000');
  add.run('c','C','9'.repeat(100)+'.999',5);
  assert.equal((await board(db,'crown')).champion,'c');
});
test('one leaderboard entry per player (best roll) and recent rolls list',async()=>{
  const db=database(),add=db.sql.prepare('INSERT INTO rng_scores(uid,name,value,at) VALUES(?,?,?,?)');
  add.run('a','Alex','1.000',1);
  add.run('a','Alex','2.000',2);
  add.run('b','Bob','5.000',3);
  add.run('b','Bob','1.500',4);
  for(const sort of ['high','low']) {
    const rows=(await board(db,sort)).rows;
    assert.equal(rows.length,2);
    assert.equal(new Set(rows.map(r=>r.uid)).size,2);
  }
  assert.deepEqual((await board(db,'high')).rows.map(r=>r.value),['5.000','2.000']);
  assert.deepEqual((await board(db,'low')).rows.map(r=>r.value),['1.000','1.500']);
  assert.deepEqual((await board(db,'high')).rows.map(r=>r.at),[3,2]);
  assert.deepEqual((await board(db,'low')).rows.map(r=>r.at),[1,4]);
  assert.equal((await board(db,'crown')).champion,'b');
  for(let i=0;i<12;i++) add.run('a','Alex',(3+i)+'.000',10+i);
  const {recent}=await playerState(db,{uid:'a'},false);
  assert.equal(recent.length,10);
  assert.equal(recent[0].value,'14.000');
});
test('authenticated roll endpoint ignores submitted scores and IDs, refuses guests and banned IPs',async t=>{
  const db=database(),access=database();
  access.sql.exec(readFileSync(new URL('../moderation/schema.sql',import.meta.url),'utf8'));
  const uid='player01', now=Date.now();
  let banned=false;
  t.mock.method(globalThis,'fetch',async url=>url.includes('lookup')?
    Response.json({users:[{localId:uid,email:'player@players.inkriot.example',displayName:'Player'}]}):
    Response.json(banned?now:null));
  const token='x.'+Buffer.from(JSON.stringify({sub:uid,aud:'jaxxedarchive',iss:'https://securetoken.google.com/jaxxedarchive',auth_time:100})).toString('base64url')+'.x';
  function call(auth=true) {
    const headers={Origin:'https://jaxxedarchive.com','CF-Connecting-IP':'192.0.2.19'};
    if(auth)headers.Authorization='Bearer '+token;
    return rng({env:{ACCESS:access,RNG:db},request:new Request('https://jaxxedarchive.pages.dev/api/rng?action=roll',
      {method:'POST',headers,body:JSON.stringify({uid:'other',score:'10000.999'})})});
  }
  assert.equal((await call(false)).status,401);
  assert.equal((await (await call()).json()).accepted,true);
  assert.equal((await (await call()).json()).accepted,false);
  assert.equal((await board(db,'crown')).champion,uid);
  banned=true;
  assert.equal((await call()).status,403);
});

test('recent board keeps repeated players and returns the last 25 rolls in reverse insertion order',async()=>{
  const db=database();
  assert.deepEqual((await board(db,'recent')).rows,[]);
  const insert=db.sql.prepare('INSERT INTO rng_scores(uid,name,value,at) VALUES(?,?,?,?)');
  for(let i=1;i<=102;i++) insert.run(i%2?'a':'b',i%2?'Ann':'Ben',i+'.000',Math.floor(i/2));
  const {rows}=await board(db,'recent');
  assert.deepEqual(rows.map(r=>r.value),Array.from({length:25},(_,i)=>(102-i)+'.000'));
  assert.deepEqual({...rows[0]},{uid:'b',name:'Ben',value:'102.000',at:51});
});

test('auto roll unlocks at 25, catches up every 5 hours (owner every hour) and never doubles',async()=>{
  const db=database(),add=db.sql.prepare('INSERT INTO rng_scores(uid,name,value,at) VALUES(?,?,?,?)');
  await setup(db);
  for(let i=0;i<24;i++) add.run('a','Alex','1.000',i);
  assert.equal(await setAuto(db,'a',true,100),false);
  add.run('a','Alex','1.000',100);
  assert.equal(await setAuto(db,'a',true,100),true);
  add.run(OWNER,'jex','1.000',100);
  await setAuto(db,OWNER,true,100);
  const rolls=async uid=>(await playerState(db,{uid},false)).rolls;
  await autoRoll(db,100+HOUR-1);
  assert.deepEqual([await rolls('a'),await rolls(OWNER)],[25,1]);
  const later=100+11*HOUR;
  await Promise.all([autoRoll(db,later),autoRoll(db,later)]);
  assert.deepEqual([await rolls('a'),await rolls(OWNER)],[27,12]);
  const state=await playerState(db,{uid:'a'},false,later);
  assert.equal(state.autoNext,100+15*HOUR);
  assert.equal(state.recent.length,25);
  assert.equal(state.recent[0].at,100+10*HOUR);
  await setAuto(db,'a',false,later);
  await autoRoll(db,later+10*HOUR,async uid=>uid===OWNER);
  assert.deepEqual([await rolls('a'),await rolls(OWNER)],[27,12]);
});
