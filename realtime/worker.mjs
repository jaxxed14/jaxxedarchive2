import {ArenaQueue} from './arena.mjs';
import {canClone} from '../ink-riot/arena.mjs';
import {allowed,accountFor} from '../moderation/access.mjs';
import {duel} from './duel.mjs';
const db='https://jaxxedarchive-default-rtdb.firebaseio.com/';
const rest=(path,token,options={})=>fetch(db+path+'.json?auth='+encodeURIComponent(token),
  {...options,redirect:'manual',signal:AbortSignal.timeout(4500)});
const reply=status=>new Response(null,{status});
export default {
  async fetch(req,env) {
    const origin=req.headers.get('Origin'), path=new URL(req.url).pathname;
    if(!allowed.has(origin)) return reply(403);
    if(path==='/live/duel' && req.method==='GET')
      return new Response('duel-v1',{headers:{'Access-Control-Allow-Origin':origin,'Cache-Control':'no-store'}});
    if(path==='/live/publish'){
      const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization,Content-Type',
        'Access-Control-Allow-Methods':'POST','Access-Control-Max-Age':'3600','Vary':'Origin'};
      if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
      if(req.method!=='POST'||!/^Bearer [\w.-]+$/.test(req.headers.get('Authorization')||'')) return new Response(null,{status:401,headers});
      if(!(Number(req.headers.get('Content-Length'))>0 && Number(req.headers.get('Content-Length'))<=64000)) return reply(413);
      const res=await env.ROOMS.get(env.ROOMS.idFromName('/live/site')).fetch(req);
      return new Response(null,{status:res.status,headers});
    }
    if(!/^\/live\/(site|arena|duel\/(?:chess|checkers|wordle)\/[\w-]{20}|fight\/[\w-]{1,96})$/.test(path)||req.headers.get('Upgrade')!=='websocket') return reply(404);
    return env.ROOMS.get(env.ROOMS.idFromName(path)).fetch(req);
  }
};
export class Room {
  constructor(ctx){this.ctx=ctx;this.pending=new Map();this.rates=new WeakMap()}
  broadcast(data,except){
    const str=JSON.stringify(data);
    for(const peer of this.ctx.getWebSockets('ready')) if(peer!==except){
      try{peer.send(str)}catch{}
    }
  }
  async publish(node,value,key,token){
    const flag=node==='glitchLoop';
    const result=await rest(flag?'message/public/glitchLoop':node,token,{
      method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(flag?value:{key,public:value})
    });
    if(!result.ok)return reply(result.status);
    const saved=await result.json();
    this.broadcast({t:'event',node,value:flag?saved:(saved?.public??null)});
    return reply(204);
  }
  async fetch(req){
    if(req.method==='POST'){
      const {node,value,key}=await req.json();
      if(!['message','poll','boost','sound','glitchLoop'].includes(node)||typeof key!=='string')return reply(400);
      const group=node==='glitchLoop'?'message':node;
      const run=(this.pending.get(group)||Promise.resolve()).then(()=>this.publish(node,value,key,req.headers.get('Authorization').slice(7))).catch(()=>reply(503));
      this.pending.set(group,run);
      return run;
    }
    const [client,server]=Object.values(new WebSocketPair());
    const path=new URL(req.url).pathname, site=path==='/live/site';
    if(path==='/live/arena'){
      this.queue ||= new ArenaQueue();
      this.queue.connect(server,async token=>{
        const user=await accountFor('Bearer '+token);
        if(!user)return null;
        const [a,ban]=await Promise.all(['inkriot/accounts/'+user.uid,'bans/'+user.uid].map(async path=>{
          const r=await rest(path,token);
          if(!r.ok)throw Error();
          return r.json();
        }));
        if(!a?.name || ban)return null;
        // Only public appearance and training leave the worker.
        const {name,lv,eq,train}=a;
        return {uid:user.uid,owned:a.owned||{},clone:canClone(user.uid),
          card:{name,lv,look:{...eq,weapon:'fists'},train}};
      });
      return new Response(null,{status:101,webSocket:client});
    }
    if(path.startsWith('/live/duel/')){
      const [game,match]=path.split('/').slice(-2);
      this.ctx.acceptWebSocket(server,['duel']);
      server.serializeAttachment({game,match});
      return new Response(null,{status:101,webSocket:client});
    }
    this.ctx.acceptWebSocket(server,[site?'ready':'fight']);
    server.serializeAttachment(site?{site:true}:{mid:path.split('/').pop()});
    return new Response(null,{status:101,webSocket:client});
  }
  async webSocketMessage(ws,raw){
    try{
      const a=ws.deserializeAttachment();
      if(typeof raw!=='string'||raw.length>(a.mid?6000:1024))throw Error();
      let rate=this.rates.get(ws);
      if(!rate||Date.now()-rate.start>=1000)this.rates.set(ws,rate={start:Date.now(),n:0});
      if(++rate.n>(a.site?6:a.game?16:100))throw Error();
      const p=JSON.parse(raw);
      if(p.t==='ping'){ws.send('{"t":"pong"}');return}
      if(a.game)return await duel(this.ctx,ws,a,p,async path=>{
        const r=await fetch(db+path+'.json',{redirect:'manual',signal:AbortSignal.timeout(4500)});
        if(!r.ok)throw Error();
        return r.json();
      });
      if(a.site||a.busy)throw Error();
      if(a.mid){
        if(p.t!=='auth'||typeof p.token!=='string')throw Error();
        ws.serializeAttachment({busy:true});
        const user=await accountFor('Bearer '+p.token);
        if(!user)throw Error();
        const [x,y,ban]=await Promise.all(['inkriot/matches/'+a.mid+'/a','inkriot/matches/'+a.mid+'/b','bans/'+user.uid].map(async path=>{
          const r=await rest(path,p.token);if(!r.ok)throw Error();return r.json()
        }));
        if(!x||!y||x===y||![x,y].includes(user.uid)||ban||ws.readyState!==1)throw Error();
        if(this.peers(ws).some(s=>s.deserializeAttachment().uid===user.uid))throw Error();
        ws.serializeAttachment({v2:p.v2===true,uid:user.uid,other:user.uid===x?y:x,expires:Date.now()+900000});
        for(const peer of this.peers(ws)){
          const b=peer.deserializeAttachment();
          if(b.uid===ws.deserializeAttachment().other&&b.other===user.uid){
            const v2=b.v2&&p.v2===true;
            const ready=JSON.stringify({t:'ready',v2,control:v2?this.ctx.storage.kv.get('control'):null});
            peer.send(ready);ws.send(ready);
          }
        }
        return;
      }
      if(!a.uid||Date.now()>a.expires)throw Error();
      if(a.v2 && p.t==='ack' && /^[\w-]{20}$/.test(p.id)){
        for(const peer of this.peers(ws))if(peer.deserializeAttachment().uid===a.other)
          peer.send(JSON.stringify({t:'ack',id:p.id}));
        return;
      }
      if(a.v2 && ['loadout','start','rounds'].includes(p.t)){
        const kv=this.ctx.storage.kv;
        const control=kv.get('control')||{loadout:{},start:{},rounds:{}};
        const n=p.n;
        if(!Number.isInteger(n)||n<1||n>5)throw Error();
        if(p.t==='loadout'){
          if(typeof p.w!=='string'||typeof p.ab!=='string'||!/^[\w-]{1,40}$/.test(p.w)||!/^[\w-]{1,40}$/.test(p.ab)||typeof p.ok!=='boolean')throw Error();
          const row=control.loadout[n]||={};
          if(!control.start[n])row[a.uid]={w:p.w,ab:p.ab,ok:p.ok};
        }else if(p.t==='start'){
          control.start[n]??=Date.now();
        }else if([a.uid,a.other,'draw'].includes(p.winner)&&control.start[n]){
          control.rounds[n]??=p.winner;
        }
        kv.put('control',control);
        this.ctx.storage.setAlarm(Date.now()+3600000);
        const message=JSON.stringify({t:'control',control});
        for(const peer of [ws,...this.peers(ws)])if([a.uid,a.other].includes(peer.deserializeAttachment().uid))peer.send(message);
        return;
      }
      const v=p.v;
      if(!Number.isInteger(v.r))throw Error();
      if(p.t==='state'){
        if(!['x','y','vx','vy','hp','n','f'].every(k=>Number.isFinite(v[k])&&Math.abs(v[k])<1e6)||typeof v.a!=='string'||!Number.isFinite(p.at))throw Error();
      }else if(p.t==='hit'){
        if(!/^[\w-]{20}$/.test(p.id)||!(v.dmg>0&&v.dmg<=33&&v.kb>0&&v.kb<=1.7)||![v.dmg,v.kb,v.dir].every(Number.isFinite)||Math.abs(v.dir)!==1||v.heavy==null||(v.ban&&a.uid!=='NuyMrQIZfeMc0x1mk3eY8CwZsHa2'))throw Error();
      }else throw Error();
      for(const peer of this.peers(ws))if(peer.deserializeAttachment().uid===a.other)peer.send(raw);
    }catch{ws.close(1008,'Invalid session')}
  }
  async alarm(){
    for(const ws of this.ctx.getWebSockets('duel'))ws.close(1000,'Match expired');
    await this.ctx.storage.deleteAll();
  }
  peers(ws){return this.ctx.getWebSockets('fight').filter(s=>s!==ws&&s.readyState===1&&s.deserializeAttachment()?.uid)}
  webSocketClose(ws){
    if(ws.deserializeAttachment()?.uid)for(const peer of this.peers(ws))peer.send('{"t":"wait"}');
    try{ws.close(1000)}catch{}
  }
  webSocketError(ws){this.webSocketClose(ws)}
}
