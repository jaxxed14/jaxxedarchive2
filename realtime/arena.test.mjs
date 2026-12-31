import test from 'node:test';
import assert from 'node:assert/strict';
import {ArenaQueue, ArenaMatch} from './arena.mjs';
import {roundWinner, scoreRound, leader, OWNER_UID} from '../ink-riot/arena.mjs';

function players(n) {
  return Array.from({length:n},(_,i)=>({
    uid:'player'+i,card:{name:'P'+i,lv:n-i,look:{weapon:'fists'}},owned:{},
    ws:{readyState:1,sent:[],send(raw){this.sent.push(JSON.parse(raw))}}
  }));
}
const loadout={t:'loadout',n:1,w:'fists',ab:'none',ok:true};
const state=(slot,hp)=>[slot,200,410,0,0,1,hp?'idle':'ko',1,hp,0,0,0,0,0,44,0,0,0,0,2,0,0,0,-1,'',0,0];
function match(t,mode,n=4) {
  const m=new ArenaMatch(players(n),mode);
  t.after(()=>clearTimeout(m.timer));
  return m;
}

test('two humans can roll all three modes and missing fighters have a driver',t=>{
  for (const [i,mode] of ['duel','teams','ffa'].entries()) {
    const q=new ArenaQueue(), [a,b]=players(2);
    q.join(a);
    assert.equal(q.timer,null);
    q.join(b);
    assert.equal(a.ws.sent.at(-1).count,2);
    q.start(()=>i/3);
    const m=a.match;
    t.after(()=>clearTimeout(m.timer));
    assert.equal(m.mode,mode);
    assert.equal(m.cards.length,mode==='duel'?2:4);
    assert.ok(m.cards.every(c=>m.players[c.driver]));
    for (const p of m.players) m.receive(p,loadout);
    assert.equal(m.phase,'fight');
  }
});
test('cancel removes a waiting player, four start immediately, next lobby is independent',t=>{
  const q=new ArenaQueue(), ps=players(5);
  q.join(ps[0]); q.join(ps[1]); q.leave(ps[1]);
  assert.equal(q.timer,null);
  assert.equal(ps[0].ws.sent.at(-1).until,0);
  ps.slice(1).forEach(p=>q.join(p));
  const m=ps[0].match;
  t.after(()=>clearTimeout(m.timer));
  assert.deepEqual(q.waiting,[ps[4]]);
  assert.equal(m.cards.filter(c=>!c.bot).length,4);
  assert.notEqual(m.mode,'duel');
  assert.equal(ps[4].match,undefined);
});
test('locked gear, impersonation, friendly fire and stale rounds are ignored',t=>{
  const m=match(t,'teams'),[a,b,c,d]=m.players;
  for (const pick of [{w:'hammer'},{ab:'clone'},{ab:'ban'}]) m.receive(a,{...loadout,...pick});
  assert.equal(m.loads[0].ok,false);
  m.players.forEach(p=>m.receive(p,loadout));
  m.at=Date.now();
  const hit={t:'hit',n:1,from:0,to:1,h:{kind:'melee',dmg:6,kb:1,dir:1}};
  m.receive(a,{...hit,to:2});
  m.receive(a,{...hit,n:2});
  m.receive(d,hit);
  m.receive(a,{...hit,h:{kind:'blackout'}});
  m.receive(a,{t:'state',n:1,rows:[state(0,0),state(1,0)]});
  assert.deepEqual(m.health,[1,1,1,1]);
  assert.equal(c.ws.sent.at(-1).t,'begin');
  assert.equal(b.ws.sent.at(-1).t,'begin');
  m.receive(a,hit);
  assert.equal(b.ws.sent.at(-1).t,'hit');
  assert.equal(d.ws.sent.at(-1).t,'begin');
});
test('a KO leaves a teammate fighting, then one shared result ends the round',t=>{
  const m=match(t,'teams');
  m.begin();
  for (const i of [1,3]) {
    m.receive(m.players[i],{t:'state',n:1,rows:[state(i,0)]});
    assert.equal(m.phase,i===1?'fight':'over');
  }
  for (const p of m.players) assert.deepEqual(p.ws.sent.at(-1).scores,[1,0]);
});
test('FFA disconnects eliminate the leaver and a pre-fight forfeit pays nothing',t=>{
  const m=match(t,'ffa');
  m.leave(m.players[0]);
  m.begin();
  assert.deepEqual(m.health,[0,1,1,1]);
  m.leave(m.players[1]);
  assert.equal(m.phase,'fight');
  m.leave(m.players[2]);
  assert.deepEqual(m.players[3].ws.sent.at(-1),{t:'forfeit',played:false});
});
test('team health, last fighter, timeout ties, and first to three',()=>{
  assert.equal(roundWinner('teams',[0,.3,.7,.2],false),null);
  assert.equal(roundWinner('teams',[0,.3,.7,.2],true),0);
  assert.equal(roundWinner('ffa',[.3,.3,0,0],true),-1);
  assert.equal(roundWinner('ffa',[0,0,.1,0],false),2);
  assert.equal(roundWinner('duel',[0,0],false),-1);
  const scores=[2,2,2,2];
  assert.ok(scoreRound(scores,2,9));
  assert.equal(leader(scores),2);
});

test('only the equipped owner can land one Ban Hammer hit on an enemy', t=>{
  const team=players(4);
  const [owner,enemy,ally,other]=team;
  owner.uid=OWNER_UID;
  const m=new ArenaMatch(team,'teams');
  t.after(()=>clearTimeout(m.timer));
  m.receive(owner,{...loadout,ab:'ban'});
  for (const p of [enemy,ally,other]) m.receive(p,loadout);
  assert.equal(m.cards[0].ab,'ban');
  m.at=Date.now();
  const hit={t:'hit',n:1,from:0,to:1,h:{kind:'ban'}};
  m.receive(owner,{...hit,to:2});
  m.receive(ally,{...hit,from:2});
  assert.equal(ally.ws.sent.at(-1).t,'begin');
  assert.equal(enemy.ws.sent.at(-1).t,'begin');
  const row=state(0,100);
  row[6]='ban';
  m.receive(owner,{t:'state',n:1,rows:[row]});
  assert.equal(enemy.ws.sent.at(-1).rows[0][6],'ban');
  m.receive(owner,hit);
  assert.deepEqual(enemy.ws.sent.at(-1),hit);
  m.receive(owner,{...hit,to:3});
  assert.equal(other.ws.sent.at(-1).t,'state');
});

test('Shadow Clone can fight, be hit and only be selected once per match',t=>{
  const team=players(2);
  const [owner,opponent]=team;
  owner.uid=OWNER_UID;
  const m=new ArenaMatch(team,'duel');
  t.after(()=>clearTimeout(m.timer));
  m.receive(owner,{...loadout,ab:'clone'});
  m.receive(opponent,loadout);
  m.at=Date.now();
  assert.equal(m.cards[0].ab,'clone');
  m.receive(owner,{t:'state',n:1,rows:[state(0,100),state(4,30)]});
  assert.equal(opponent.ws.sent.at(-1).rows[1][8],30);
  const hit={t:'hit',n:1,from:4,to:1,h:{kind:'clone',dmg:4.2,kb:1,dir:1,heavy:false}};
  m.receive(owner,hit);
  assert.deepEqual(opponent.ws.sent.at(-1),hit);
  m.receive(opponent,{...hit,from:1,to:4,h:{...hit.h,kind:'melee'}});
  assert.equal(owner.ws.sent.at(-1).to,4);
  m.n=2;
  m.pick();
  m.receive(owner,{...loadout,n:2,ab:'clone'});
  assert.equal(m.loads[0].ab,'none');
  m.receive(owner,{...loadout,n:2,ab:'ban'});
  assert.equal(m.loads[0].ab,'ban');
});
