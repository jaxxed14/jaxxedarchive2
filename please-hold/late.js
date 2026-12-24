// After hours: the same game, broken. Black and white, no music, a pigeon with no head.
// Switched from the admin panel (shift/public in the database). It is deliberately not mentioned
// anywhere players can see, the update log included.
(() => {
  'use strict';
  const URL_='https://jaxxedarchive-default-rtdb.firebaseio.com/shift/public.json';
  const KEY='hold.shift';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const remarks=['You sound different today.','I did not move anything.','You were here yesterday.','Nobody else came in.',
    'It is behind the number.','Do not turn around.','The line was never connected.','I counted your fingers.',
    'It is still ringing.','Who taught you that number?','You already know this one.','Please do not hang up.'];
  const Late=window.Late={on:false,remarks};

  const texts=[
    ['.badge','EMPLOYEE<br>OF<br><b>EVERY MONTH</b>'],
    ['.intro .eyebrow','<i></i> STILL ON THE LINE'],
    ['.callbar > span:not(.meter)','Listener'],
    [':is(#night,.night-copy) span','You are not alone on the line.']
  ].map(([at,late])=>{
    const el=document.querySelector(at);
    return {el,late,normal:el.innerHTML};
  });
  const title=document.title;

  function set(on){
    if(on===Late.on)return;
    Late.on=on;
    document.documentElement.classList.toggle('late',on);
    document.title=on?'Please Hold.':title;
    for(const t of texts)t.el.innerHTML=on?t.late:t.normal;
  }

  // Never changes in the middle of a shift: only while the front page is showing.
  let wanted=false;
  const home=document.getElementById('home');
  const apply=()=>{if(!home.hidden)set(wanted)};
  try{wanted=localStorage.getItem(KEY)==='late'}catch{}
  set(wanted);
  new MutationObserver(apply).observe(home,{attributes:true,attributeFilter:['hidden']});
  async function check(){
    if(document.hidden)return;
    try{
      const r=await fetch(URL_+'?t='+Date.now(),{cache:'no-store'});
      if(!r.ok)return;
      const v=await r.json();
      wanted=v?.text==='late';
      try{localStorage.setItem(KEY,wanted?'late':'')}catch{}
      apply();
    }catch{}
  }
  check();
  setInterval(check,30000);
  document.addEventListener('visibilitychange',check);

  // The pop-up photos lose their heads too.
  const ad=document.getElementById('ad');
  new MutationObserver(()=>{
    const photo=Late.on&&ad.querySelector('img[src="boss.svg"]');
    if(photo)photo.src='late.svg';
  }).observe(ad,{childList:true});

  // The coo, far too loud, five times in a row, for no reason. A limiter keeps it from hurting.
  let audio,out,coo,playing=[];
  async function wake(){
    if(!Late.on)return;
    try{
      if(!audio){
        audio=new AudioContext();
        const limit=audio.createDynamicsCompressor();
        limit.threshold.value=-8;limit.ratio.value=20;limit.attack.value=.003;
        out=audio.createGain();out.gain.value=3.2;
        out.connect(limit).connect(audio.destination);
        coo=await audio.decodeAudioData(await (await fetch('coo.mp3')).arrayBuffer());
      }
      if(audio.state==='suspended')await audio.resume();
    }catch{}
  }
  for(const e of ['pointerdown','keydown'])document.addEventListener(e,wake,{passive:true});
  function burstOfCoos(){
    if(!coo||audio.state!=='running')return;
    const gap=Math.min(.5,coo.duration);
    for(let i=0;i<5;i++){
      const s=audio.createBufferSource();
      s.buffer=coo;s.connect(out);
      s.start(audio.currentTime+i*gap,0,gap);
      playing.push(s);
      s.onended=()=>{playing=playing.filter(p=>p!==s)};
    }
  }
  // Sound off, pause or leaving the tab cuts it short.
  setInterval(()=>{
    if(!playing.length||(Late.on&&Late.allowed?.()))return;
    playing.forEach(s=>s.stop());playing=[];
  },200);
  const between=(a,b)=>a+Math.random()*(b-a);
  (function cooLater(){
    setTimeout(()=>{
      if(Late.on&&Late.allowed?.())burstOfCoos();
      cooLater();
    },between(14000,35000));
  })();

  // The game breaks up for a moment: it tears, jumps and garbles its own words. Never the number or
  // the keys, so a call can still be won. No flashing, and nothing moves with reduced motion.
  const junk='#%&@$?!/\\|<>=+*';
  function garble(el,ms){
    if(!el||el.dataset.garbled)return;
    const was=el.textContent;
    const now=was.replace(/\S/g,c=>Math.random()<.4?junk[Math.floor(Math.random()*junk.length)]:c);
    el.dataset.garbled='1';el.textContent=now;
    // Put it back, unless the game has written something new in the meantime.
    setTimeout(()=>{delete el.dataset.garbled;if(el.textContent===now)el.textContent=was},ms);
  }
  function tear(){
    const bar=document.createElement('div');
    bar.className='late-tear';bar.setAttribute('aria-hidden','true');
    bar.style.top=between(0,95)+'%';bar.style.height=between(4,46)+'px';
    bar.style.backgroundPositionX=between(-200,200)+'px';
    document.body.append(bar);
    setTimeout(()=>bar.remove(),between(90,320));
  }
  function glitch(){
    for(let i=0,n=3+Math.floor(Math.random()*6);i<n;i++)setTimeout(tear,between(0,450));
    const seen=[...document.querySelectorAll('.box,.keys button,header button')].filter(e=>e.getClientRects().length);
    for(let i=0;i<4&&seen.length;i++){
      const el=seen.splice(Math.floor(Math.random()*seen.length),1)[0];
      const x=between(-28,28),top=between(10,60);
      el.animate([
        {translate:x+'px 0',clipPath:'inset('+top+'% 0 '+(80-top)+'% 0)'},
        {translate:-x+'px 3px',clipPath:'none'},
        {translate:x/2+'px -2px'}
      ],{duration:between(160,380),easing:'steps(3,end)'});
    }
    const words=[...document.querySelectorAll('h1,#rule,#desc,#remark,#call,.intro p,#record,.brand')].filter(e=>e.getClientRects().length);
    for(const el of words)if(Math.random()<.45&&!el.children.length)garble(el,between(180,500));
  }
  (function glitchLater(){
    setTimeout(()=>{
      if(Late.on&&!reduced.matches&&!document.hidden)glitch();
      glitchLater();
    },between(2500,9000));
  })();
})();
