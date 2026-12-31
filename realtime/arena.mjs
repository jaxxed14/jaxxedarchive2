import {OWNER_UID, canClone, botCard, teamOf, leader, roundWinner, scoreRound} from '../ink-riot/arena.mjs';

const weapons = ['fists','bat','nunchucks','daggers','katana','spear','hammer','watergun'];
const abilities = ['none','heal','shield','blink','crossbow','poison','blackout','wet','clone','ban'];
const actions = ['idle','jump','run','block','dash','light','heavy','heal','hurt','ko','ban'];
const send = (p, data) => {
  if (p.ws.readyState === 1) p.ws.send(JSON.stringify(data));
};
const validState = v => Array.isArray(v) && v.length === 27 && actions.includes(v[6]) &&
  v.every((x,i) => i===6 || (i===24 ? typeof x==='string' && /^(|L|H|LH|HL|LHL|HLH)$/.test(x)
    : Number.isFinite(x) && Math.abs(x)<(i===25 ? 1e14 : 1e6))) &&
  Math.abs(v[5]) === 1 && v[8] >= 0 && v[8] <= 150 &&
  v[1]>=0 && v[1]<=960 && Math.abs(v[2])<=1000 && v[19]>=0 && v[19]<=2;

// One queue per site. The regular (non-hibernating) socket API keeps the short
// fill timer and active rounds alive. No combat traffic goes through Firebase.
export class ArenaQueue {
  waiting = [];
  users = new Map();
  connect(ws, authenticate) {
    ws.accept();
    let player, busy = false, rate = 0, since = Date.now();
    const expire = setTimeout(() => ws.close(1008,'Sign in'),15000);
    const leave = () => {
      clearTimeout(expire);
      if (player && this.users.get(player.uid) === player) this.leave(player);
    };
    ws.addEventListener('close',leave);
    ws.addEventListener('error',leave);
    ws.addEventListener('message', async ({data}) => {
      try {
        if (Date.now()-since>=1000) { since=Date.now(); rate=0; }
        if (++rate>100 || typeof data!=='string' || data.length>5000) throw Error();
        const msg=JSON.parse(data);
        if (msg.t==='ping') return ws.send('{"t":"pong"}');
        if (!player) {
          if (busy || msg.t!=='join' || typeof msg.token!=='string') throw Error();
          busy=true;
          const user=await authenticate(msg.token);
          if (!user || this.users.has(user.uid) || ws.readyState!==1) throw Error();
          clearTimeout(expire);
          player={...user,ws};
          this.join(player);
        } else if (player.match) player.match.receive(player,msg);
      } catch {
        leave();
        ws.close(1008,'Invalid arena session');
      }
    });
  }
  join(p) {
    this.users.set(p.uid,p);
    this.waiting.push(p);
    this.schedule();
  }
  leave(p) {
    this.users.delete(p.uid);
    if (p.match) return p.match.leave(p);
    this.waiting=this.waiting.filter(x=>x!==p);
    this.schedule();
  }
  schedule() {
    const count=this.waiting.length;
    if (count>=4) return this.start();
    if (count<2) {
      clearTimeout(this.timer);
      this.timer=null;
    } else if (!this.timer) {
      this.until=Date.now()+8000;
      this.timer=setTimeout(()=>this.start(),8000);
    }
    for (const p of this.waiting) send(p,{t:'queue',count,until:this.timer?this.until:0});
  }
  start(random=Math.random) {
    clearTimeout(this.timer);
    this.timer=null;
    const players=this.waiting.splice(0,4);
    const choices=players.length===2?['duel','teams','ffa']:['teams','ffa'];
    const mode=choices[Math.floor(random()*choices.length)];
    // Put the two most experienced players on opposite sides.
    players.sort((a,b)=>b.card.lv-a.card.lv);
    if (mode==='teams' && players.length===4) [players[2],players[3]]=[players[3],players[2]];
    new ArenaMatch(players,mode);
  }
}

export class ArenaMatch {
  n=1;
  phase='pick';
  constructor(players,mode) {
    this.players=players;
    this.mode=mode;
    this.scores=Array(mode==='ffa'?4:2).fill(0);
    const id=crypto.randomUUID();
    this.cards=players.map((p,i)=>{
      p.match=this;
      p.slot=i;
      return {...p.card,uid:p.uid,driver:i};
    });
    while (this.cards.length<4 && mode!=='duel') {
      const i=this.cards.length;
      this.cards.push({...botCard(i),driver:mode==='teams'?i%2:i%players.length});
    }
    this.broadcast({t:'match',mode,id,cards:this.cards});
    this.pick();
  }
  broadcast(msg,except) {
    for (const p of this.players) if (p!==except && !p.gone) send(p,msg);
  }
  later(ms,fn) {
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>fn.call(this),ms);
  }
  pick() {
    this.phase='pick';
    this.loads=this.cards.map(c=>({w:c.look.weapon,ab:c.ab==='clone'?'none':c.ab||'none',ok:!!c.bot||!!c.left}));
    this.broadcast({t:'pick',n:this.n,loads:this.loads});
    this.later(this.n===1?33000:21000,this.begin);
  }
  begin() {
    this.phase='fight';
    this.at=Date.now()+3000;
    this.clones=new Set();
    this.health=this.cards.map((c,i)=>{
      const pick=this.loads[i];
      c.look.weapon=pick.w;
      c.ab=pick.ab;
      if (pick.ab==='clone') {
        const team=teamOf(this.mode,i);
        if (this.clones.has(team)) pick.ab=c.ab='none';
        else { this.clones.add(team); this.players[i].used=true; }
      }
      return c.left?0:1;
    });
    this.broadcast({t:'begin',n:this.n,at:this.at,loads:this.loads});
    this.later(63000,()=>this.resolve(true));
  }
  receive(p,msg) {
    if (this.phase==='done' || p.gone || msg.n!==this.n) return;
    if (this.phase==='pick' && msg.t==='loadout') {
      const {w,ab,ok}=msg;
      if (this.loads[p.slot].ok || !weapons.includes(w) || !abilities.includes(ab) ||
          (w!=='fists' && !p.owned['weapon_'+w]) ||
          (ab==='ban' ? p.uid!==OWNER_UID :
           ab==='clone' ? (!canClone(p.uid) || p.used) : ab!=='none' && !p.owned['ability_'+ab])) return;
      const taken=ab==='clone' && this.loads.some((l,i)=>i!==p.slot && l.ok &&
        l.ab==='clone' && teamOf(this.mode,i)===teamOf(this.mode,p.slot));
      this.loads[p.slot]={w,ab:taken?'none':ab,ok:ok===true};
      this.broadcast({t:'loads',n:this.n,loads:this.loads});
      if (this.loads.every(l=>l.ok)) this.begin();
      return;
    }
    if (this.phase!=='fight') return;
    const card=i=>Number.isInteger(i)&&i>=0&&i<8&&this.cards[i%4];
    const controls=i=>card(i)?.driver===p.slot && (i<4 || card(i).ab==='clone');
    const hammer=i=>i===p.slot && p.uid===OWNER_UID && card(i).ab==='ban';
    if (msg.t==='state') {
      if (!Array.isArray(msg.rows) || msg.rows.length>4) return;
      if (!msg.rows.every(v=>validState(v) && controls(v[0]) && (v[6]!=='ban' || hammer(v[0])))) return;
      for (const v of msg.rows) {
        const i=v[0];
        if (i>=4 || !this.health[i]) continue;
        const max=100+5*(card(i).train?.grit||0);
        this.health[i]=Math.min(1,v[8]/max);
      }
      this.broadcast({t:'state',n:this.n,rows:msg.rows,at:Date.now()},p);
      if (this.health.includes(0)) this.resolve(false);
    } else if (msg.t==='hit' && Date.now()>=this.at-100) {
      const {from,to,h}=msg;
      if (!controls(from) || !card(to) || !this.health[from%4] || !this.health[to%4] ||
          teamOf(this.mode,from%4)===teamOf(this.mode,to%4)) return;
      if (h.kind==='ban') {
        if (!hammer(from) || to>=4 || Date.now()<p.nextHammer) return;
        p.nextHammer=Date.now()+1400;
        const target=this.players[card(to).driver];
        if (target!==p) send(target,{t:'hit',n:this.n,from,to,h:{kind:'ban'}});
        return;
      }
      if ((from>=4)!==(h.kind==='clone') || (to>=4 && card(to).ab!=='clone')) return;
      if (!['wet','blackout','melee','water','bolt','poison','surge','clone'].includes(h.kind)) return;
      if (['wet','blackout'].includes(h.kind)) {
        if (card(from).ab!==h.kind || from>=4) return;
      } else if (!(h.dmg>0 && h.dmg<=33 && h.kb>0 && h.kb<=1.7 && Math.abs(h.dir)===1 &&
                   [h.dmg,h.kb,h.dir].every(Number.isFinite))) return;
      const target=this.players[card(to).driver];
      if (target!==p) send(target,{t:'hit',n:this.n,from,to,h:{kind:h.kind,dmg:h.dmg,kb:h.kb,dir:h.dir,heavy:h.heavy===true}});
    }
  }
  resolve(timeout) {
    const winner=roundWinner(this.mode,this.health,timeout);
    if (winner===null) return;
    const done=scoreRound(this.scores,winner,this.n);
    this.phase=done?'done':'over';
    this.broadcast({t:'result',n:this.n,scores:this.scores,winner,final:done?leader(this.scores):null});
    if (done) clearTimeout(this.timer);
    else this.later(2400,()=>{this.n++;this.pick()});
  }
  leave(p) {
    p.gone=true;
    if (this.phase==='done') return;
    const active=this.players.filter(x=>!x.gone);
    const teams=new Set(active.map(x=>teamOf(this.mode,x.slot)));
    if (teams.size<2) {
      clearTimeout(this.timer);
      this.phase='done';
      this.broadcast({t:'forfeit',played:this.n>1 || Date.now()>this.at});
      return;
    }
    this.cards.forEach((c,i)=>{
      if (c.driver!==p.slot) return;
      c.left=true;
      this.loads[i].ok=true;
      if (this.health) this.health[i]=0;
      this.broadcast({t:'left',slot:i});
    });
    if (this.phase==='fight') this.resolve(false);
    else if (this.phase==='pick' && this.loads.every(l=>l.ok)) this.begin();
  }
}
