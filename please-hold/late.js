// After hours: the same game, broken. Black and white, no music, a pigeon with no head.
// Switched from the admin panel (shift/public in the database). It is deliberately not mentioned
// anywhere players can see, the update log included.
(() => {
  'use strict';
  const URL_='https://jaxxedarchive-default-rtdb.firebaseio.com/shift/public.json';
  const KEY='hold.shift';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const remarks=['Don\u2019t look behind you.','I did not move anything.','You were here yesterday.','Nobody else came in.',
    'It is behind the number.','Do not turn around.','The line was never connected.','I counted your fingers.',
    'It is still ringing.','Who taught you that number?','You already know this one.','Please do not hang up.'];
  const Late=window.Late={on:false,remarks,scare};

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

  const icon=document.querySelector('link[rel="icon"]');
  function swapPictures(){
    if(icon)icon.href=Late.on?'late.svg':'boss.svg';
    for(const img of document.querySelectorAll(Late.on?'img[src="boss.svg"]':'img[src="late.svg"]'))
      img.src=Late.on?'late.svg':'boss.svg';
  }
  // The switch is checked every second, so a flip in the admin panel lands straight away.
  let busy=false;
  function flip(on){
    if(on===Late.on)return;
    set(on);
    swapPictures();
    if(!on){
      document.querySelectorAll('.late-scare').forEach(e=>e.remove());
      document.documentElement.classList.remove('late-scared','late-nofont');
    }
    dispatchEvent(new Event('latechange'));
  }
  async function check(){
    if(busy||document.hidden)return;
    busy=true;
    try{
      const r=await fetch(URL_+'?t='+Date.now(),{cache:'no-store',signal:AbortSignal.timeout(6000)});
      if(r.ok){
        const v=await r.json();
        const on=v?.text==='late';
        try{localStorage.setItem(KEY,on?'late':'')}catch{}
        flip(on);
      }
    }catch{}
    busy=false;
  }
  try{if(localStorage.getItem(KEY)==='late'){set(true);swapPictures()}}catch{}
  check();
  setInterval(check,1000);
  document.addEventListener('visibilitychange',check);

  // The pop-up photos lose their heads too.
  const ad=document.getElementById('ad');
  new MutationObserver(()=>{
    const photo=Late.on&&ad.querySelector('img[src="boss.svg"]');
    if(photo)photo.src='late.svg';
  }).observe(ad,{childList:true});

  // The coo, far too loud, five times in a row, for no reason. A limiter keeps it from hurting.
  let audio,out,coo,shriek,playing=[];
  async function wake(){
    if(!Late.on)return;
    try{
      if(!audio){
        audio=new AudioContext();
        const limit=audio.createDynamicsCompressor();
        limit.threshold.value=-8;limit.ratio.value=20;limit.attack.value=.003;
        out=audio.createGain();out.gain.value=3.2;
        out.connect(limit).connect(audio.destination);
        const load=async file=>audio.decodeAudioData(await (await fetch(file)).arrayBuffer());
        [coo,shriek]=await Promise.all([load('coo.mp3'),load('scare.mp3')]);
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

  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const shown=sel=>[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length);

  // Messing up: the screen dies, a moment of quiet, then it is in your face, then you are put
  // out of the game. One cut, no flashing. done(false) if the switch was turned off part way.
  function scare(sound,done){
    const box=document.createElement('div');
    box.className='late-scare';box.setAttribute('aria-hidden','true');
    document.body.append(box);
    document.documentElement.classList.add('late-scared');
    playing.forEach(s=>s.stop());playing=[];
    setTimeout(()=>{
      if(!box.isConnected)return;
      // No lunge: it is just there, sitting still, and the whole picture will not stop shaking.
      const face=new Image();face.src='late.svg';face.alt='';
      const ghost=face.cloneNode();ghost.className='ghost';
      const grain=document.createElement('div');grain.className='grain';
      const words=document.createElement('p');words.textContent=pick(['you weren\u2019t supposed to get that wrong.',
        'he was on the line the whole time.','it remembers your number now.','there was never anyone to call.']);
      box.append(face,ghost,grain,words);box.classList.add('now');
      if(sound)yell();
      if(!reduced.matches){
        shake(face,18,55,4);
        shake(ghost,40,110,7);
        grain.animate(Array.from({length:30},()=>({translate:between(-60,60)+'px '+between(-60,60)+'px'})),
          {duration:2600,easing:'steps(1,end)',fill:'forwards'});
      }
    },HIT*1000);
    setTimeout(()=>{
      const out=box.isConnected;
      // Leave the black up while the games page loads.
      if(out){box.replaceChildren();setTimeout(()=>{box.remove();document.documentElement.classList.remove('late-scared')},1500)}
      done(out);
    },HIT*1000+2600);
  }
  // A hard tremble that gets worse: a new position about every 30ms, from `from` to `to` pixels out.
  function shake(el,from,to,turn){
    const n=85;
    el.animate(Array.from({length:n},(_,i)=>{
      const far=from+(to-from)*i/n;
      return {translate:between(-far,far)+'px '+between(-far,far)+'px',rotate:between(-turn,turn)+'deg',
        scale:String(.92+i/n*.14)};
    }),{duration:2600,easing:'steps(1,end)',fill:'forwards'});
  }
  // Seconds of quiet before it appears.
  const HIT=1.6;
  // Half a second of scare.mp3, then dead silence. The file starts with 0.59s of nothing: skipped.
  function yell(){
    if(!shriek||audio.state!=='running')return;
    const s=audio.createBufferSource();
    s.buffer=shriek;s.connect(audio.destination);
    s.start(audio.currentTime,.59,.5);
  }

  // Glitches that look like a badly made website having a bad day: things load wrong, read
  // "undefined", lose their styling or land in the wrong place, then recover. The number and the
  // keys are left alone, so a call can still be won.
  function swapText(el,text,ms){
    if(el.dataset.broken||el.children.length)return;
    const was=el.textContent;
    el.dataset.broken='1';el.textContent=text;
    // Put it back, unless the game has written something new in the meantime.
    setTimeout(()=>{delete el.dataset.broken;if(el.textContent===text)el.textContent=was},ms);
  }
  function briefly(el,cls,ms){
    el.classList.add(cls);
    setTimeout(()=>el.classList.remove(cls),ms);
  }
  const faults=[
    // a value that never loaded
    ()=>{
      const [el,text]=pick([['#call','CALL NaN / 12'],['#best','Best undefined/12'],['#misses','Errors [object Object]'],
        ['#rule','undefined'],['#desc','null'],['#remark','{{remark}}'],['#record','Best: NaN/12 calls'],['.brand','COOP TELECOM\uFFFD\uFFFD']]);
      const target=shown(el)[0];
      if(target)swapText(target,text,between(900,2600));else return true;
    },
    // a picture that fails to load
    ()=>{
      const frame=pick(shown('.bird'));
      if(!frame||frame.querySelector('.late-missing'))return true;
      const img=document.createElement('img');
      img.className='late-missing';img.alt=frame.classList.contains('avatar')?'':'boss.svg';img.src='data:,';
      frame.append(img);frame.classList.add('late-noart');
      setTimeout(()=>{img.remove();frame.classList.remove('late-noart')},between(900,2200));
    },
    // one box loses its stylesheet
    ()=>{const el=pick(shown('.box,header button,#hint'));if(el)briefly(el,'late-unstyled',between(500,1500))},
    // the fonts drop out
    ()=>briefly(document.documentElement,'late-nofont',between(700,1800)),
    // something lands in the wrong place and stays there a while
    ()=>{
      const el=pick(shown('.order,.boss,#speech,.lcd,header button,h1,.intro .action,.badge,#track'));
      if(el)briefly(el,'late-shifted',between(1200,3000));
    },
    // the page hangs for a moment
    ()=>{
      const running=document.getAnimations().filter(a=>a.playState==='running');
      running.forEach(a=>a.pause());
      setTimeout(()=>running.forEach(a=>a.play()),between(500,1100));
    }
  ];
  (function glitchLater(){
    setTimeout(()=>{
      if(Late.on&&!document.hidden&&!document.querySelector('.late-scare')){
        const i=Math.floor(Math.random()*faults.length);
        // if there was nothing on screen for that one, break a box instead
        if(faults[i]())faults[2]();
      }
      glitchLater();
    },between(1800,6000));
  })();
})();
