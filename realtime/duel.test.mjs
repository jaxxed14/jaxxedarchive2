import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {create,playerId,apply,duel} from './duel.mjs';
import {Room} from './worker.mjs';
const [a,b]=await Promise.all(['a','b'].map(x=>playerId(x.repeat(64))));
const base={white:a,black:b,tc:'60+0'};
for(const game of ['chess','checkers']){
  test(game+' server uses the browser rules',()=>{
    const read=f=>readFileSync(new URL(f,import.meta.url),'utf8').replace(/\r/g,'');
    const rules=read(game+'.mjs').split('\n').slice(1).join('\n').split('export {')[0].trim();
    assert.ok(read('../'+game+'/index.html').includes(rules));
  });
  test(game+' legal moves, stale retries, resignations and turn ownership',()=>{
    const room=create(game,base);
    const first={t:'move',n:0,move:game==='chess'?'52-36':'40-33'};
    assert.equal(apply(room,a,{...first,move:'0-55'},1),false);
    assert.equal(apply(room,b,first,2),false);
    assert.ok(apply(room,a,first,3));
    assert.equal(apply(room,a,first,4),false);
    assert.ok(apply(room,b,{t:'resign'},5));
    assert.equal(room.live.resign,b);
  });
}
test('server clock starts after the opening pair',()=>{
  const room=create('chess',base);
  apply(room,a,{t:'move',n:0,move:'52-36'},1);
  apply(room,b,{t:'move',n:1,move:'12-28'},99999);
  assert.equal(apply(room,b,{t:'flag'},100000),false);
  assert.ok(apply(room,b,{t:'flag'},160000));
  assert.equal(room.live.flag,'w');
});
test('only offered words and the first correct guess count',()=>{
  const r=create('wordle',{players:{[a]:{},[b]:{}},offers:{[a]:['APPLE'],[b]:['PLANT']}});
  assert.equal(apply(r,a,{t:'pick',word:'PLANT'},1),false);
  assert.ok(apply(r,a,{t:'pick',word:'APPLE'},2));
  assert.ok(apply(r,b,{t:'pick',word:'PLANT'},3));
  assert.ok(apply(r,b,{t:'guess',word:'APPLE',n:0},4));
  assert.equal(apply(r,a,{t:'guess',word:'PLANT',n:0},5),false);
  assert.equal(r.live.winner,b);
});
function socket(data){
  return {readyState:1,serializeAttachment(v){data=v},deserializeAttachment:()=>data,
    sent:[],send(x){this.sent.push(JSON.parse(x))},close(){this.readyState=3}};
}
function context(peers){
  const data=new Map();
  return {getWebSockets:()=>peers,storage:{kv:{get:k=>structuredClone(data.get(k)),put:(k,v)=>data.set(k,structuredClone(v))},setAlarm(){}}};
}
test('reconnect restores a match and rejects an unrelated session',async()=>{
  const join={game:'chess',match:'room'};
  const x=socket(join),y=socket(join),ctx=context([x,y]);
  const send=(s,p)=>duel(ctx,s,s.deserializeAttachment(),p,async()=>base);
  await send(x,{t:'join',secret:'a'.repeat(64)});
  await assert.rejects(send(socket(join),{t:'join',secret:'c'.repeat(64)}));
  await send(x,{t:'move',n:0,move:'52-36'});
  assert.equal(y.sent.length,0);
  await send(y,{t:'join',secret:'b'.repeat(64)});
  assert.deepEqual(y.sent.at(-1).live.moves,['52-36']);
});
test('Ink Riot relays hits and receipts and keeps the first round result',async()=>{
  const peer=(uid,other)=>socket({uid,other,v2:true,expires:Date.now()+60000});
  const x=peer(a,b),y=peer(b,a),room=new Room(context([x,y]));
  const send=(s,p)=>room.webSocketMessage(s,JSON.stringify(p));
  await send(x,{t:'loadout',n:1,w:'fists',ab:'none',ok:true});
  assert.equal(y.sent.at(-1).control.loadout[1][a].w,'fists');
  await send(y,{t:'start',n:1});
  const id='a'.repeat(20);
  await send(x,{t:'hit',id,v:{r:1,dmg:5,kb:1,dir:1,heavy:false}});
  assert.equal(y.sent.at(-1).id,id);
  await send(y,{t:'ack',id});
  assert.equal(x.sent.at(-1).t,'ack');
  await send(x,{t:'rounds',n:1,winner:a});
  await send(y,{t:'rounds',n:1,winner:b});
  assert.equal(y.sent.at(-1).control.rounds[1],a);
});
