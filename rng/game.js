(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const api = 'https://jaxxedarchive.pages.dev/api/rng';
  const stage = $('stage'), display = $('display'), roll = $('roll');
  const fx = $('fx'), ctx = fx.getContext('2d');
  let player, state, mode='high', epoch=0, boardVersion=0, busy=false, revealing=false;
  let audio, gain, sound=true, skip=false, until=0, autoUntil=0, finalText='', lastCheck=0;
  const motion = () => {
    try { if (JSON.parse(localStorage.getItem('jxSettings') || '{}').motion === false) return false; } catch {}
    return !matchMedia('(prefers-reduced-motion:reduce)').matches;
  };
  let testing=false;
  const owner=()=>!!player && player.uid===JXAccount.OWNER_UID;
  // Keep arbitrary precision in the input. Abbreviate only the final overlay.
  const fmt = value => value && value.length>108 ? value.slice(0,12)+'…'+value.slice(-10) : value ? value.replace(/\B(?=(\d{3})+\.)/g,',') : '—';
  // Chance of rolling this number or higher, from the same rules the server uses
  // (first digit 1-9, each extra digit 40%, up to 100 whole digits, then 3 decimals).
  function rarity(value) {
    const n=value.indexOf('.');
    const lead=value.replace('.','').slice(0,15).padEnd(15,'0');
    const frac=((+lead[0]-1)+Number('0.'+lead.slice(1)))/9;
    const longer=n>=100?0:Math.pow(.4,n);
    const odds=1/(longer+Math.pow(.4,n-1)*.6*(1-frac));
    if(!isFinite(odds))return '';
    if(odds<1.05)return 'Every roll';
    if(odds<1e6)return '1 in '+(odds<10?odds.toFixed(1).replace(/\.0$/,''):Math.round(odds).toLocaleString());
    const exp=Math.floor(Math.log10(odds)), m=(odds/Math.pow(10,exp)).toFixed(1).replace(/\.0$/,'');
    const sup=String(exp).replace(/\d/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]);
    return '1 in '+m+' × 10'+sup;
  }
  function status(s) { $('status').textContent=s; }

  // Upgrades unlock by total rolls. None of them changes luck or the hourly limit.
  const UPGRADES=[
    {at:5,id:'quick',name:'Quick reveal',info:'Your digits appear much faster.',options:['Off','On']},
    {at:10,id:'sparks',name:'Spark colors',info:'Recolor the sparks around your number.',options:['Default','Fire','Toxic','Candy']},
    {at:15,name:'Longer history',info:'Your recent rolls list keeps 25 instead of 10.'},
    {at:20,name:'Lifetime stats',info:'See your average size, million rolls and start date.'},
    {at:25,name:'Auto roll',info:'Rolls for you, even while you are away.'},
    {at:50,id:'sky',name:'Skies',info:'Change the page background.',options:['Default','Sunset','Emerald','Void']},
    {at:75,id:'number',name:'Number colors',info:'Recolor your rolled number.',options:['Default','Gold','Rose','Mint']},
    {at:100,name:'Gold name',info:'Your name turns gold on the Highest and Lowest boards.'},
    {at:200,id:'shape',name:'Celebrations',info:'Change what bursts out of a roll.',options:['Sparks','Stars','Hearts','Confetti']},
    {at:500,name:'Legend badge',info:'A ★ Legend tag by your name on the boards.'}
  ];
  const SPARKS={Fire:['#ffd166','#ff8c42','#ff4d4d'],Toxic:['#d9ff4f','#57ff8a','#00e0b0'],Candy:['#ff8fd8','#b79bff','#8ee8ff']};
  let chosen={};
  const unlocked=u=>(state?.rolls||0)>=u.at || (u.at===25&&owner());
  // A saved choice only counts while this account has the upgrade.
  const pick=id=>{const u=UPGRADES.find(u=>u.id===id);return unlocked(u)&&u.options.includes(chosen[id])?chosen[id]:u.options[0];};
  const chosenKey=()=>'rng-upgrades:'+(player?.uid||'');
  function applyUpgrades(){
    document.body.dataset.sky=pick('sky');document.body.dataset.number=pick('number');
  }
  function upgradeRow(u){
    const row=document.createElement('div'),title=document.createElement('b'),info=document.createElement('span');
    const open=unlocked(u);
    row.className='upgrade'+(open?'':' locked');
    title.textContent=(open?'✓ ':'🔒 ')+u.name;
    info.textContent=open?u.info:u.info+' Unlocks at '+u.at+' rolls ('+(state?.rolls||0)+'/'+u.at+').';
    row.append(title,info);
    if(!open)return row;
    if(u.options){
      const select=document.createElement('select');
      select.setAttribute('aria-label',u.name);
      for(const o of u.options)select.add(new Option(o,o));
      select.value=pick(u.id);
      select.onchange=()=>{
        chosen[u.id]=select.value;
        try {localStorage.setItem(chosenKey(),JSON.stringify(chosen));} catch {}
        applyUpgrades();
      };
      row.append(select);
    }
    if(u.at===20&&state?.stats){
      const s=document.createElement('span');
      s.textContent='Average '+state.stats.digits.toFixed(2)+' digits · '+state.stats.millions+' million+ rolls · since '+new Date(state.stats.since).toLocaleDateString();
      row.append(s);
    }
    if(u.at===25){
      const b=document.createElement('button'),hours=state.autoHours;
      b.type='button';b.disabled=busy||revealing||testing;
      b.textContent=(state.auto?'On':'Off')+' · every '+(hours===1?'hour':hours+' hours')+(state.auto?' (turn off)':' (turn on)');
      b.onclick=async()=>{b.disabled=true;await sync('auto&on='+(state.auto?0:1));paintUpgrades();};
      row.append(b);
    }
    return row;
  }
  function paintUpgrades(){
    if(!player||!state){
      const p=document.createElement('p');p.textContent=player?'Could not load your rolls. Try again.':'Sign in to see your upgrades.';
      $('upgradeList').replaceChildren(p);return;
    }
    $('upgradeList').replaceChildren(...UPGRADES.map(upgradeRow));
  }
  $('upgrades').onclick=()=>{paintUpgrades();$('shop').showModal();};
  function text(id,s) { const el=$(id); if(el.textContent!==s) el.textContent=s; }

  // Synthesize every sound locally. Only a user gesture starts audio.
  try {sound=localStorage.getItem('rng-sound')!=='off';} catch {}
  function mixer() {
    if(!sound) return;
    try {
      if(!audio) {
        audio=new (window.AudioContext||window.webkitAudioContext)();
        gain=audio.createGain();gain.gain.value=.34;gain.connect(audio.destination);
      }
      if(audio.state==='suspended') audio.resume().catch(()=>{});
    } catch {}
  }
  function tone(hz,duration=.18,volume=.16,offset=0,type='sine') {
    if(!sound||!gain) return;
    const t=audio.currentTime+offset, wave=audio.createOscillator(), envelope=audio.createGain();
    wave.type=type;wave.frequency.value=hz;
    envelope.gain.setValueAtTime(0,t);envelope.gain.linearRampToValueAtTime(volume,t+.009);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+duration);
    wave.connect(envelope);envelope.connect(gain);wave.start(t);wave.stop(t+duration+.04);
  }
  const notes=[0,2,4,7,9,12,14,16,19,21,24,26];
  function pitch(i) {return 220*Math.pow(2,notes[Math.min(i,11)]/12);}
  function soundUI(){
    text('sound',sound?'Sound on':'Muted');$('sound').setAttribute('aria-pressed',String(sound));
    if(gain) gain.gain.value=sound ? .34 : 0;
  }
  soundUI();
  $('sound').onclick=()=>{sound=!sound;mixer();soundUI();tone(660);
    try {localStorage.setItem('rng-sound',sound?'on':'off');} catch {} };
  $('how').onclick=()=>$('guide').showModal();
  $('account').onclick=()=>JXAccount.open();
  $('skip').onclick=()=>{skip=true;};

  // A single canvas for orbiting motes, radial trails and expanding rings.
  let w,h,last=0,motes=[],rings=[],pointerX=0,pointerY=0;
  const stars=Array.from({length:82},()=>[Math.random()*6.283,.22+Math.random()*.65,Math.random()+.2]);
  function resize() {
    w=stage.clientWidth;h=stage.clientHeight;
    const ratio=Math.min(2,devicePixelRatio||1);
    fx.width=Math.round(w*ratio);fx.height=Math.round(h*ratio);ctx.setTransform(ratio,0,0,ratio,0,0);
    if(finalText) fit(finalText);
  }
  new ResizeObserver(resize).observe(stage);resize();
  const colors=['#76f7ff','#9cb6ff','#d58aff','#ffca6f','#ff92d3','#fff3c0','#fbfcff'];
  function burst(power,color,x=w/2,y=h/2) {
    if(!motion()) return;
    const amount=Math.floor(12+power*16);
    const own=SPARKS[pick('sparks')], shape={Stars:'★',Hearts:'♥',Confetti:'■'}[pick('shape')];
    if(own)color=own[Math.floor(Math.random()*own.length)];
    for(let i=0;i<amount;i++){
      const a=Math.random()*Math.PI*2,s=(.18+Math.random()*.63)*Math.min(w,h)*(1+power*.13);
      motes.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,age:0,life:.34+Math.random()*(.4+power*.08),color:i%4?(own?own[i%own.length]:color):'#fff',shape});
    }
    if(power>=1) rings.push({x,y,age:0,color});
    if(motes.length>650)motes.splice(0,motes.length-650);
  }
  stage.onpointermove=e=>{const r=stage.getBoundingClientRect();pointerX=(e.clientX-r.left)/w-.5;pointerY=(e.clientY-r.top)/h-.5;};
  stage.onpointerleave=()=>{pointerX=pointerY=0;};
  stage.onpointerdown=e=>{if(revealing)return;const r=stage.getBoundingClientRect();burst(.6,colors[1],e.clientX-r.left,e.clientY-r.top);};
  let animate=motion();
  setInterval(()=>{animate=motion();},1500);
  function frame(t){
    requestAnimationFrame(frame);
    if(document.hidden||t-last<(revealing||motes.length?14:32))return;
    const dt=Math.min(.05,(t-last)/1000);last=t;ctx.clearRect(0,0,w,h);
    if(!animate){motes=[];rings=[];return;}
    ctx.globalCompositeOperation='lighter';
    const size=Math.min(w*.75,h);
    for(const [ang,orbit,k] of stars){
      const a=ang+t*.00019*k,r=size*orbit;
      const x=w/2+Math.cos(a)*r+pointerX*20*k, y=h/2+Math.sin(a)*r*.63+pointerY*16*k;
      ctx.globalAlpha=(.35+.28*Math.sin(ang*10+t*.002))*k;
      ctx.fillStyle='#9adfff';ctx.fillRect(x,y,k*2,k*2);
    }
    for(const p of motes){
      p.age+=dt;const f=Math.max(0,1-p.age/p.life);
      p.x+=p.vx*dt*f;p.y+=p.vy*dt*f;
      ctx.globalAlpha=f;ctx.strokeStyle=p.color;ctx.lineWidth=1+1.5*f;
      if(p.shape){ctx.fillStyle=p.color;ctx.font=(7+9*f)+'px sans-serif';ctx.fillText(p.shape,p.x,p.y);continue;}
      ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x-p.vx*.042*f,p.y-p.vy*.042*f);ctx.stroke();
    }
    motes=motes.filter(p=>p.age<p.life);
    for(const ring of rings){
      ring.age+=dt;ctx.globalAlpha=Math.max(0,1-ring.age*1.6);ctx.strokeStyle=ring.color;
      ctx.lineWidth=2;ctx.beginPath();ctx.arc(ring.x,ring.y,size*(.12+ring.age*.88),0,Math.PI*2);ctx.stroke();
    }
    rings=rings.filter(r=>r.age<.63);ctx.globalAlpha=1;
  }
  requestAnimationFrame(frame);

  function idle() {
    finalText='';display.className='';display.style.cssText='';display.textContent='';
    text('trail','');text('reaction','');text('rarity','');$('sphere').style.filter='';$('sphere').src='orbit.svg';
    display.getAnimations().forEach(a=>a.cancel());rings=[];motes=[];
  }
  function fit(str){
    const length=str.length;
    display.style.width='94%';
    const px=Math.min(h*.22,w*.88/(length*.6),98);
    display.style.fontSize=Math.max(14,px)+'px';
    if(length>28)display.style.fontSize=Math.min(20,w/20)+'px';
  }
  const levels=['First light','Pulse','Surge','Nova','Supernova','Hypernova','Million club','Starbreaker','Event horizon','Billion club','Galaxy shift','Quasar','Trillion club'];
  function result(value,celebrate){
    const digits=value.indexOf('.'), tier=Math.min(12,digits-1);
    const color=colors[Math.min(colors.length-1,Math.floor(tier/2))];
    $('sphere').src='orbit.svg#draw';$('sphere').style.filter='hue-rotate('+tier*18+'deg)';
    finalText=fmt(value);display.className='final';display.textContent=finalText;fit(finalText);
    text('trail','');text('reaction',tier===12&&digits>13 ? digits+' digits' : levels[tier]);
    $('reaction').style.color=color;
    text('rarity',rarity(value));
    if(!celebrate)return;
    if(motion()) display.animate([{opacity:0,scale:'.66'},{opacity:1,scale:'1.06',offset:.62},{scale:'1'}],{duration:480,easing:'cubic-bezier(.22,.8,.25,1)'});
    burst(1+tier*.8,color);
    const session=epoch;
    for(let i=1;i<=Math.floor(tier/2);i++)setTimeout(()=>{
      if(session===epoch && finalText===fmt(value))burst(1+tier*.42,i%2?color:'#a7faff',w*(.15+.7*Math.random()),h*(.12+.76*Math.random()));
    },190*i);
    const chord=[0,4,7,12,16,19,24,28,31,36];
    chord.slice(0,2+Math.floor(tier*.7)).forEach((n,i)=>tone(196*2**(n/12),.72+tier*.065,.18,i*.096));
    if(tier>=3)tone(98,1.8,.25,0,'triangle');
    if(tier>=6)tone(146.83,2.4,.2,.24);
    if(tier>=9)tone(293.66,2.5,.18,.48);
  }
  async function reveal(value,session){
    idle();revealing=true;skip=false;controls();
    $('sphere').src='orbit.svg#draw';$('skip').hidden=false;
    status('Revealing your number…');
    let revealed='';
    for(const char of value){
      if(session!==epoch)return;
      if(skip||document.hidden)break;
      const i=revealed.length;
      // No unrevealed characters, slots or final-width layout enter the DOM.
      text('trail',revealed.length>16?'…'+revealed.slice(-16):revealed);
      text('display',char);
      const quick=pick('quick')==='On';
      const ms=quick?55:motion()?Math.max(165,475-i*14):210;
      if(motion()){
        display.animate([{opacity:.1,scale:'1.45',filter:'blur(7px)'},{opacity:1,scale:'1',filter:'blur(0)',offset:.48},{opacity:1}],{duration:ms*.9,easing:'ease-out'});
        burst(.35,colors[Math.floor(i/3)%colors.length]);
      }
      tone(char==='.'?147:pitch(i),.29,.15,0,'triangle');
      revealed+=char;
      await new Promise(done=>setTimeout(done,ms));
    }
    if(session!==epoch)return;
    if(testing && skip)display.getAnimations().forEach(a=>a.cancel());
    revealing=false;$('skip').hidden=true;result(value,(testing||!skip)&&!document.hidden);
    status((testing?'Test only · ':'Your roll · ')+fmt(value));controls();
  }

  async function request(query,authUser){
    const headers={};
    if(authUser){
      const current=firebase.app('inkriot').auth().currentUser;
      if(!current||authUser.uid!==current.uid)throw Error('Account changed. Please try again.');
      if(window.jxDeviceId)headers['X-JX-Device']=window.jxDeviceId;
      headers.Authorization='Bearer '+await current.getIdToken();
    }
    const response=await fetch(api+query,{method:authUser?'POST':'GET',headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(16000)});
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'Could not connect.');
    return data;
  }
  function paintRecent(){
    const box=$('recent'), list=state?.recent||[];
    if(!list.length){
      const p=document.createElement('p');p.className='none';
      p.textContent=player?'Roll to start your history.':'Sign in to see your rolls.';
      box.replaceChildren(p);return;
    }
    const fragment=document.createDocumentFragment();
    list.forEach((r,i)=>{
      const row=document.createElement('div'),num=document.createElement('strong'),when=document.createElement('span');
      row.className='rr'+(i?'':' newest');
      num.textContent=fmt(r.value);
      num.title=rarity(r.value);
      when.textContent=new Date(r.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
      row.append(num,when);fragment.appendChild(row);
    });
    box.replaceChildren(fragment);
  }
  function paintStats(){
    paintRecent();applyUpgrades();
    text('best',fmt(state?.best));text('low',fmt(state?.low));text('count',state?state.rolls.toLocaleString():'—');
  }
  function controls(){
    const left=Math.max(0,Math.ceil((until-performance.now())/1000));
    $('testing').hidden=!owner();
    $('testing').disabled=busy||revealing;
    $('custom').readOnly=revealing;
    for(const btn of $('presets').children)btn.disabled=revealing;
    roll.disabled=busy||revealing||(!testing&&!!left);
    const clock=[Math.floor(left/3600),Math.floor(left/60)%60,left%60].map(n=>String(n).padStart(2,'0')).join(':');
    const auto=state?.autoNext ? Math.max(0,Math.ceil((autoUntil-performance.now())/1000)) : null;
    text('autoNote',auto===null||testing?'':'Auto roll in '+[Math.floor(auto/3600),Math.floor(auto/60)%60,auto%60].map(n=>String(n).padStart(2,'0')).join(':'));
    text('roll',revealing?'Revealing…':busy?'Connecting…':testing?'Test number  ✦':!player?'Sign in to roll':!state?'Retry connection':left?'Next roll · '+clock:'Roll number  ✦');
    $('replay').hidden=testing||busy||revealing||!state?.latest;
    $('account').disabled=busy||revealing;$('refresh').disabled=busy||revealing;
    document.querySelectorAll('[data-mode]').forEach(b=>b.disabled=busy||revealing);
  }
  async function sync(action){
    const session=epoch, user=player;
    busy=true;controls();
    if(action==='roll') {boardVersion++;tone(164,.3);status('Saving your roll…');}
    try{
      const data=await request('?action='+action,user);
      if(session!==epoch)return;
      const rolled=data.accepted||(state&&data.rolls>state.rolls);
      state=data;until=performance.now()+Math.max(0,data.next-data.now);lastCheck=Date.now();
      autoUntil=performance.now()+Math.max(0,data.autoNext-data.now);
      applyUpgrades();
      if(rolled)await reveal(data.latest,session);
      else if(data.latest){
        result(data.latest,false);
        status(data.autoRolled>0?'Auto rolled '+data.autoRolled+' while you were away':data.next>data.now?'Last roll · Saved to your account':'Your next roll is ready.');
      }else status('One roll per hour · Three decimal places');
      if(session!==epoch)return;
      paintStats();
    }catch(e){
      if(session!==epoch)return;
      state=null;until=0;status('Could not sync. Retry to check your saved roll.');
    }finally{
      if(session===epoch){busy=false;controls();loadBoard();}
    }
  }
  function setTesting(on){
    testing=on && owner();
    document.body.classList.toggle('testing',testing);
    $('lab').hidden=!testing;
    text('testing',testing?'Exit testing':'Testing Grounds');
    idle();
    if(testing){
      status('Enter a number of at least 1 with up to three decimal places.');
    }else{
      if(state?.latest)result(state.latest,false);
      status(state?.latest?'Last roll · '+fmt(state.latest):'One roll per hour · Three decimal places');
    }
    controls();
  }
  $('testing').onclick=()=>{if(owner()&&!busy&&!revealing)setTesting(!testing);};
  for(const btn of $('presets').children)btn.onclick=()=>{
    $('custom').value='1'+'0'.repeat(Number(btn.dataset.power))+'.000';
  };
  function preview(){
    if(!owner())return;
    const raw=$('custom').value.trim();
    const parts=/^([0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.([0-9]{1,3}))?$/.exec(raw);
    const whole=parts && parts[1].replaceAll(',','').replace(/^0+/,'');
    if(!whole){
      status('Enter 1 or higher, with up to three decimal places.');
      $('custom').focus();return;
    }
    const value=whole+'.'+(parts[2]||'').padEnd(3,'0');
    mixer();
    reveal(value,epoch);
  }
  roll.onclick=()=>{
    if(busy||revealing)return;
    if(testing)return preview();
    if(!player)return JXAccount.open();
    mixer();sync(state?'roll':'state');
  };
  $('replay').onclick=async()=>{
    if(testing||!state?.latest||busy||revealing)return;
    mixer();boardVersion++;const session=epoch;
    await reveal(state.latest,session);if(session===epoch)loadBoard();
  };
  function empty(msg){
    const p=document.createElement('p');p.className='empty';p.textContent=msg;$('board').replaceChildren(p);
  }
  let recentSnapshot=null, pendingBoard, pollTimer;
  // An account can only roll once per hour, so its server timestamp identifies each roll.
  const rollKey=r=>r.uid+':'+r.at;
  function startPolling(){
    clearInterval(pollTimer);
    pollTimer=setInterval(()=>{
      if(pendingBoard!==boardVersion)loadBoard();
    },mode==='recent'?3000:60000);
  }
  async function loadBoard(){
    if(busy||revealing||document.hidden)return;
    const version=++boardVersion;
    pendingBoard=version;
    try{
      const data=await request('?board='+mode);
      if(version!==boardVersion||revealing)return;
      const board=$('board');
      const recent=mode==='recent';
      const previous=recentSnapshot;
      if(recent){
        text('boardLimit','LAST 25');
        const signature=JSON.stringify([player?.uid,data.champion,data.rows]);
        if(previous?.signature===signature)return;
        recentSnapshot={signature,keys:new Set(data.rows.map(rollKey))};
      }
      if(!data.rows.length){empty('No rolls recorded yet.');return;}
      const firstOld=recent&&previous ? data.rows.findIndex(r=>previous.keys.has(rollKey(r))) : 0;
      const added=firstOld<0 ? data.rows.length : firstOld;
      const scroll=board.scrollTop;
      const fragment=document.createDocumentFragment();
      data.rows.forEach((r,i)=>{
        const row=document.createElement('div'),name=document.createElement('div');
        const rank=document.createElement('em'),score=document.createElement('strong');
        row.className='score'+(player?.uid===r.uid?' mine':'')+(mode==='high'&&!i?' champ':'');
        rank.textContent=i+1;name.textContent=r.name;
        if(r.rolls>=100&&mode!=='rolls')name.className='gold';
        if(r.uid===data.champion){
          const badge=document.createElement('small');badge.textContent='♛ RNG #1';name.appendChild(badge);
        }
        if(r.rolls>=500){
          const tag=document.createElement('small');tag.textContent='★ Legend';name.appendChild(tag);
        }
        score.textContent=mode==='rolls'?r.rolls.toLocaleString():fmt(r.value);
        if(mode!=='rolls'&&r.at){
          const when=document.createElement('small');when.className='when';
          when.textContent=new Date(r.at).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});
          score.appendChild(when);
        }
        row.append(rank,name,score);fragment.appendChild(row);
      });
      board.replaceChildren(fragment);
      if(added && scroll>0 && firstOld>0){
        // Keep the same roll in view while reading older entries.
        board.scrollTop=scroll+board.children[added].offsetTop-board.firstElementChild.offsetTop;
      }else if(added && scroll===0 && motion()){
        for(const row of Array.from(board.children).slice(0,added)){
          row.animate([{opacity:0,transform:'translateY(-18px)'},{opacity:1,transform:'translateY(0)'}],
            {duration:360,easing:'cubic-bezier(.2,.8,.25,1)'});
        }
      }
    }catch{
      if(version!==boardVersion)return;
      if(mode==='recent' && recentSnapshot)text('boardLimit','Retrying…');
      else empty('Rankings unavailable. Use ↻ to retry.');
    }finally{
      if(pendingBoard===version)pendingBoard=null;
    }
  }
  $('refresh').onclick=loadBoard;
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{
    mode=b.dataset.mode;
    recentSnapshot=null;
    startPolling();
    document.querySelectorAll('[data-mode]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    text('boardLimit',mode==='recent'?'LAST 25':'TOP 100');
    $('board').setAttribute('aria-label',mode==='recent'?'Recent rolls, newest first':'Rankings');
    text('metric',mode==='rolls'?'Rolls':'Number');
    empty('Loading…');$('board').scrollTop=0;loadBoard();
  });
  JXAccount.onChange(user=>{
    epoch++;boardVersion++;busy=false;revealing=false;state=null;until=0;player=user;
    chosen={};try {chosen=JSON.parse(localStorage.getItem(chosenKey()))||{};} catch {}
    if($('shop').open)$('shop').close();
    setTesting(false);$('custom').value='1000000000.000';$('skip').hidden=true;text('account',user?.name||'Log in');paintStats();
    status('One roll per hour · Three decimal places');
    if(player)sync('state');else{controls();loadBoard();}
  });
  setInterval(()=>{
    if(!player||busy||revealing)return;
    controls();
    // Show an auto roll as it comes due.
    if(state?.autoNext&&!testing&&!document.hidden&&performance.now()>=autoUntil&&Date.now()-lastCheck>10000)sync('state');
  },500);
  startPolling();
  function resume(){
    if(document.hidden||busy||revealing||testing)return;
    if(player&&Date.now()-lastCheck>5000)sync('state');else loadBoard();
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',e=>{if(e.persisted)resume();});
})();
