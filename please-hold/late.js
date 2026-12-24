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
  const whispers=['dont look behind you','dont turn around','it can hear you dialing','why did you come back',
    'someone else is on this line','that was not your number','stop looking at the screen','is your door closed?',
    'you are not the one dialing','it is closer now','keep your eyes on the keys','hang up. hang up. hang up.',
    'who is that next to you','do not answer the next one','i can see you','the last caller is still here'];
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
      document.querySelectorAll('.late-scare,.late-whisper').forEach(e=>e.remove());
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

  const pick=a=>a[Math.floor(Math.random()*a.length)];
  const shown=sel=>[...document.querySelectorAll(sel)].filter(e=>e.getClientRects().length);

  // A line that shows up somewhere on the screen and goes again.
  function whisper(){
    const el=document.createElement('div');
    el.className='late-whisper';el.textContent=pick(whispers);
    document.body.append(el);
    // Somewhere that does not hide the number, the instructions or the keys.
    const keep=shown('.keys,.lcd,#hint,#brief,#panel,.intro,header button');
    const clear=()=>{
      const a=el.getBoundingClientRect();
      return keep.every(k=>{const b=k.getBoundingClientRect();return a.right<b.left||a.left>b.right||a.bottom<b.top||a.top>b.bottom});
    };
    let found=false;
    for(let i=0;i<30&&!found;i++){
      el.style.left=between(2,60)+'%';el.style.top=between(1,94)+'%';
      found=clear();
    }
    if(!found)return el.remove();
    setTimeout(()=>el.remove(),between(1600,3200));
  }
  (function whisperLater(){
    setTimeout(()=>{
      if(Late.on&&!document.hidden&&!document.querySelector('.late-scare'))whisper();
      whisperLater();
    },between(5000,13000));
  })();

  // Messing up: the screen dies, a heartbeat in the quiet, then it is in your face, then you are put
  // out of the game. One cut, no flashing. done(false) if the switch was turned off part way.
  function scare(sound,done){
    const box=document.createElement('div');
    box.className='late-scare';box.setAttribute('aria-hidden','true');
    document.body.append(box);
    document.documentElement.classList.add('late-scared');
    playing.forEach(s=>s.stop());playing=[];
    if(sound)dread();
    setTimeout(()=>{
      if(!box.isConnected)return;
      const face=new Image();face.src='late.svg';face.alt='';
      const words=document.createElement('p');words.textContent=pick(['BEHIND YOU','IT HEARD YOU','DONT LOOK','WHY DID YOU HANG UP']);
      box.append(face,words);box.classList.add('now');
      if(!reduced.matches){
        face.animate([{transform:'scale(.15)'},{transform:'scale(1.05)',offset:.08},{transform:'scale(1.4)'}],{duration:2600,fill:'forwards'});
        box.animate([0,-22,18,-14,20,-10,12,0].map(x=>({translate:x+'px '+(-x/2)+'px'})),{duration:420,iterations:3});
      }
    },HIT*1000);
    setTimeout(()=>{
      const out=box.isConnected;
      // Leave the black up while the games page loads.
      if(out){box.replaceChildren();setTimeout(()=>{box.remove();document.documentElement.classList.remove('late-scared')},1500)}
      done(out);
    },HIT*1000+2600);
  }
  // Seconds of quiet before it appears.
  const HIT=1.6;
  // The sound of it, all made here: a heartbeat, a drop, strings scraping against each other, something
  // breathing, and the coo played backwards and far too slow, in a long empty room.
  function dread(){
    if(!audio||audio.state!=='running')return;
    const t=audio.currentTime,hit=t+HIT,end=hit+2.7;
    const master=audio.createGain();master.gain.value=.8;
    const limit=audio.createDynamicsCompressor();limit.threshold.value=-10;limit.ratio.value=20;limit.attack.value=.003;
    master.connect(limit).connect(audio.destination);
    // the room
    const room=audio.createConvolver(),tail=audio.createBuffer(2,audio.sampleRate*3,audio.sampleRate);
    for(let c=0;c<2;c++){
      const d=tail.getChannelData(c);
      for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,2.5);
    }
    room.buffer=tail;
    const wet=audio.createGain();wet.gain.value=.45;room.connect(wet).connect(master);
    // a volume envelope: [time, level] points
    function env(points,echo=true){
      const g=audio.createGain();g.gain.setValueAtTime(0,t);
      g.gain.setValueAtTime(0,points[0][0]);
      for(const [at,v] of points.slice(1))g.gain.linearRampToValueAtTime(v,at);
      g.connect(master);if(echo)g.connect(room);
      return g;
    }
    function tone(type,from,to,start,stop,into){
      const o=audio.createOscillator();o.type=type;
      o.frequency.setValueAtTime(from,start);o.frequency.exponentialRampToValueAtTime(to,stop);
      o.connect(into);o.start(start);o.stop(stop);
      return o;
    }
    // heartbeat, the second pair closer
    for(const at of [.15,.37,.95,1.13])
      tone('sine',85,38,t+at,t+at+.18,env([[t+at,0],[t+at+.015,.8],[t+at+.18,0]],false));
    // the floor drops
    tone('sine',95,24,hit,end,env([[hit,0],[hit+.02,.9],[end,0]],false));
    // strings a hair apart, shaking and sliding up
    const strings=env([[hit,0],[hit+.04,.11],[hit+.5,.07],[end-.4,.13],[end,0]]);
    for(const hz of [622,659,698,1245,1319]){
      const o=tone('sawtooth',hz,hz*1.09,hit,end,strings);
      const wobble=audio.createOscillator(),depth=audio.createGain();
      wobble.frequency.value=between(6,11);depth.gain.value=hz*.018;
      wobble.connect(depth).connect(o.frequency);wobble.start(hit);wobble.stop(end);
    }
    // breathing right by your ear
    const air=audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate),a=air.getChannelData(0);
    for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;
    const breath=audio.createBufferSource();breath.buffer=air;
    const mouth=audio.createBiquadFilter();mouth.type='bandpass';mouth.Q.value=5;
    mouth.frequency.setValueAtTime(500,hit);
    mouth.frequency.linearRampToValueAtTime(1800,hit+1.1);mouth.frequency.linearRampToValueAtTime(350,end);
    breath.connect(mouth).connect(env([[hit+.2,0],[hit+.9,.6],[hit+1.3,.05],[hit+1.9,.5],[end,0]]));
    breath.start(hit);breath.stop(end);
    // the bird, backwards
    if(coo){
      const back=audio.createBuffer(coo.numberOfChannels,coo.length,coo.sampleRate);
      for(let c=0;c<coo.numberOfChannels;c++)back.getChannelData(c).set(Float32Array.from(coo.getChannelData(c)).reverse());
      for(const [rate,delay] of [[.42,0],[.31,.55]]){
        const s=audio.createBufferSource();s.buffer=back;s.playbackRate.value=rate;
        s.connect(env([[hit+delay,0],[hit+delay+.03,.9],[end,.5]]));s.start(hit+delay);s.stop(end);
      }
    }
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
