import * as chess from './chess.mjs';
import * as checkers from './checkers.mjs';

export const routes = {chess:'wordle/chess', checkers:'wordle/checkers', wordle:'wordle'};
const engines = {chess,checkers};
const lifetime = 6*3600000;

export async function playerId(secret) {
  if (!/^[a-f0-9]{64}$/.test(secret)) throw Error('Invalid session');
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret));
  return 'cf'+Array.from(new Uint8Array(hash,0,12), b=>b.toString(16).padStart(2,'0')).join('');
}

export function create(game, data) {
  const ids = game==='wordle' ? Object.keys(data.players) : [data.white,data.black];
  if (ids.length!==2 || ids[0]===ids[1] || !ids.every(id=>/^cf[a-f0-9]{24}$/.test(id))) throw Error('Invalid players');
  const room = {game,ids,live:{},expires:Date.now()+lifetime};
  if(game==='wordle') {
    room.offers=ids.map(id=>Object.values(data.offers[id]));
    room.live={guesses:{},secrets:{}};
  } else {
    room.position=engines[game].initS();
    room.live={moves:[],times:[]};
    if(game==='chess' && /^(60\+0|180\+2|300\+0|600\+0|900\+10)$/.test(data.tc)) {
      const [base,inc]=data.tc.split('+').map(Number);
      room.clock={left:[base*1000,base*1000],inc:inc*1000};
    }
  }
  return room;
}

// Only the Durable Object decides order. Duplicate commands after a reconnect are harmless.
export function apply(room,id,p,now) {
  const {game,ids,live,clock}=room, side=ids.indexOf(id);
  if(side<0 || live.winner || live.flag || live.resign || now>=room.expires)return false;
  if(game==='wordle'){
    const other=ids[1-side];
    if(typeof p.word!=='string'||!/^[A-Z]{5}$/.test(p.word))return false;
    if(p.t==='pick' && !live.secrets[id] && room.offers[side].includes(p.word)){
      live.secrets[id]=p.word;
      return true;
    }
    if(p.t!=='guess'||!live.secrets[id]||!live.secrets[other])return false;
    const guesses=live.guesses[id]||[];
    if(p.n!==guesses.length || guesses.length>=6)return false;
    guesses.push(p.word);
    live.guesses[id]=guesses;
    if(p.word===live.secrets[other])live.winner=id;
    return true;
  }
  const n=live.moves.length, turn=n%2;
  if(clock && n>=2){
    const left=clock.left[turn]-Math.max(0,now-live.times[n-1]);
    if(left<=0){live.flag=turn?'b':'w';return true}
  }
  if(p.t==='resign'){live.resign=id;return true}
  if(p.t!=='move'||turn!==side||p.n!==n||n>=1500)return false;
  const engine=engines[game];
  const move=engine.legal(room.position).find(m=>engine.enc(m)===p.move);
  if(!move)return false;
  if(clock && n>=2)clock.left[turn]+=clock.inc-Math.max(0,now-live.times[n-1]);
  room.position=engine.ap(room.position,move);
  live.moves.push(p.move);
  live.times.push(now);
  return true;
}

export async function duel(ctx,ws,a,p,read) {
  const kv=ctx.storage.kv;
  if(!a.player){
    if(p.t!=='join'||a.busy)throw Error();
    ws.serializeAttachment({...a,busy:true});
    const id=await playerId(p.secret);
    let room=kv.get('match');
    if(!room){
      const data=await read(routes[a.game]+'/matches/'+a.match);
      room=kv.get('match')||create(a.game,data);
    }
    if(!room.ids.includes(id)||Date.now()>=room.expires)throw Error();
    if(!kv.get('match')){
      kv.put('match',room);
      ctx.storage.setAlarm(room.expires);
    }
    ws.serializeAttachment({...a,player:id});
    ws.send(JSON.stringify({t:'sync',live:room.live}));
    return;
  }
  const room=kv.get('match');
  if(!room || Date.now()>=room.expires)throw Error();
  const changed=apply(room,a.player,p,Date.now());
  if(changed)kv.put('match',room);
  const data=JSON.stringify({t:'sync',live:room.live});
  for(const peer of ctx.getWebSockets('duel')){
    if(peer!==ws && (!changed||!peer.deserializeAttachment()?.player))continue;
    try{peer.send(peer===ws?JSON.stringify({t:'sync',live:room.live,ack:p.seq}):data)}catch{}
  }
}
