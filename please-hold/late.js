// After hours: the same game, slightly wrong. Switched from the admin panel (shift/public in the
// database). It is deliberately not mentioned anywhere players can see, the update log included.
(() => {
  'use strict';
  const URL_='https://jaxxedarchive-default-rtdb.firebaseio.com/shift/public.json';
  const KEY='hold.shift';
  const NS='http://www.w3.org/2000/svg';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const remarks=['You sound different today.','I did not move anything.','You were here yesterday.','Nobody else came in.',
    'It is behind the number.','Do not turn around.','The line was never connected.','I counted your fingers.',
    'It is still ringing.','Who taught you that number?','You already know this one.','Please do not hang up.'];
  const Late=window.Late={on:false,remarks};

  // Extra parts for every portrait. late.css keeps them hidden the rest of the time.
  function draw(parent,tag,attrs,before){
    const el=document.createElementNS(NS,tag);
    for(const k in attrs)el.setAttribute(k,attrs[k]);
    parent.insertBefore(el,before||null);
    return el;
  }
  for(const svg of document.querySelectorAll('.bird .caller')){
    const face=svg.querySelector('.face'),eyes=svg.querySelector('.eyes');
    // Hollow sockets, under the pupils so the two pinpricks still follow the cursor.
    draw(eyes,'path',{class:'late-only',fill:'#050307',stroke:'none',
      d:'M230 172Q277 128 339 187Q342 268 266 260Q212 246 230 172ZM333 172Q400 118 449 178Q466 264 386 264Q325 254 333 172Z'},
      eyes.querySelector('.pupils'));
    // A mouth that never closes, with teeth a bird should not have.
    const mouth=draw(face,'g',{class:'late-only'},face.querySelector('.jaw').nextSibling);
    draw(mouth,'path',{d:'M212 281L385 276L217 332Z',fill:'#0d0509',stroke:'none'});
    for(let i=0;i<10;i++){
      const x=222+i*13.5;
      draw(mouth,'rect',{x,y:280-i*.3,width:12,height:17-(i%3)*2,rx:4,fill:'#e6dcc0','stroke-width':2.5});
    }
    for(let i=0;i<8;i++){
      const x=222+i*14,y=330-(x-217)*.33;
      draw(mouth,'rect',{x,y:y-13+(i%2)*2,width:12,height:13,rx:4,fill:'#d8cba8','stroke-width':2.5,
        transform:'rotate(-18 '+(x+6)+' '+y+')'});
    }
    // Something small in the corner that is only there now and then.
    const other=draw(svg,'g',{class:'late-only late-other'});
    draw(other,'path',{d:'M168 345Q150 240 190 190Q232 165 252 215Q262 290 240 350Z',fill:'#07050a',stroke:'none'});
    draw(other,'circle',{cx:197,cy:222,r:4,fill:'#fff',stroke:'none'});
    draw(other,'circle',{cx:221,cy:220,r:4,fill:'#fff',stroke:'none'});
  }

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

  // Leave it alone for a while and it comes closer.
  let still;
  function stir(){
    clearTimeout(still);
    document.documentElement.classList.remove('late-still');
    still=setTimeout(()=>document.documentElement.classList.add('late-still'),9000);
  }
  for(const e of ['pointermove','pointerdown','keydown'])document.addEventListener(e,stir,{passive:true});
  stir();

  // Now and then, one head tilts too far for a moment.
  (function twitch(){
    setTimeout(()=>{
      if(Late.on&&!reduced.matches&&!document.hidden){
        const birds=[...document.querySelectorAll('.bird')].filter(b=>b.getClientRects().length);
        const head=birds[Math.floor(Math.random()*birds.length)]?.querySelector('.recoil');
        head?.animate([{transform:'rotate(0)'},{transform:'rotate(-24deg)',offset:.1},
          {transform:'rotate(-24deg)',offset:.9},{transform:'rotate(0)'}],{duration:700,easing:'steps(12,end)'});
      }
      twitch();
    },7000+Math.random()*14000);
  })();
})();
