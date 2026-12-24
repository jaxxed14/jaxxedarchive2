(() => {
  'use strict';
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const birds=[...document.querySelectorAll('.bird')];
  const actors=birds.map((bird,i)=>{
    const svg=document.getElementById('caller-art').content.firstElementChild.cloneNode(true);
    // Each portrait owns its own SVG definitions, including while the others are hidden.
    for(const name of ['phone','dots']){
      const id='ph-'+i+'-'+name;
      svg.querySelector('#'+name).id=id;
      svg.querySelectorAll('[href="#'+name+'"]').forEach(n=>n.setAttribute('href','#'+id));
      svg.querySelectorAll('[fill="url(#'+name+')"]').forEach(n=>n.setAttribute('fill','url(#'+id+')'));
    }
    if(bird.classList.contains('avatar'))svg.setAttribute('viewBox','120 15 490 490');
    bird.querySelector('img').replaceWith(svg);
    const get=cls=>svg.querySelector('.'+cls);
    return {bird,svg,jaw:get('jaw'),gape:get('gape'),face:get('face'),eyes:get('eyes'),
      recoil:get('recoil'),phone:get('receiver'),brows:get('brows'),pupils:get('pupils')};
  });

  // Aim each visible portrait from its own eye position, even in a scaled or tilted frame.
  let cursor=null, gazeFrame=0;
  function aim(){
    gazeFrame=0;
    if(!cursor)return;
    const targets=[];
    for(const {svg} of actors){
      if(!svg.getClientRects().length)continue;
      const matrix=svg.getScreenCTM();
      if(!matrix)continue;
      const point=cursor.matrixTransform(matrix.inverse());
      const dx=point.x-333,dy=point.y-208;
      const length=Math.max(150,Math.hypot(dx,dy));
      if(Number.isFinite(length))targets.push([svg,dx/length,dy/length]);
    }
    for(const [svg,x,y] of targets){
      svg.style.setProperty('--gaze-x',x);
      svg.style.setProperty('--gaze-y',y);
      svg.classList.add('tracking');
    }
  }
  function scheduleAim(){
    if(cursor&&!gazeFrame)gazeFrame=requestAnimationFrame(aim);
  }
  function idle(){
    cursor=null;
    for(const {svg} of actors)svg.classList.remove('tracking');
  }
  function follow(e){
    if(e.pointerType!=='mouse'&&e.pointerType!=='pen')return idle();
    cursor=new DOMPoint(e.clientX,e.clientY);
    scheduleAim();
  }
  document.addEventListener('pointermove',follow,{passive:true});
  document.addEventListener('pointerdown',follow,{passive:true});
  document.documentElement.addEventListener('pointerleave',idle);
  window.addEventListener('blur',idle);
  window.addEventListener('resize',scheduleAim);
  window.addEventListener('scroll',scheduleAim,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)idle()});
  const portraits=new ResizeObserver(scheduleAim);
  for(const {bird} of actors)portraits.observe(bird);

  // Relative loudness sampled at 40 ms intervals from the three coos.
  const mouths={
    coo:[0,26,24,12,16,18,32,57,82,97,100,96,93,90,83,67,48,27,22,16,0],
    coo2:[0,78,40,25,72,61,79,65,74,100,79,45,33,0],
    coo3:[0,12,11,23,14,29,38,20,40,35,20,42,35,32,38,52,46,61,60,57,88,100,0]
  };
  let speechFrame,impactUntil=0;
  function talk(voice,rate){
    cancelAnimationFrame(speechFrame);
    const curve=mouths[voice],start=performance.now();
    document.body.classList.add('talking');
    function frame(now){
      const time=Math.max(0,(now-start)*rate/40),i=Math.floor(time);
      const level=((curve[i]||0)*(1-time+i)+(curve[i+1]||0)*(time-i))/100;
      const open=reduced.matches||now<impactUntil?0:Math.sqrt(level);
      for(const a of actors){
        a.jaw.setAttribute('transform','rotate('+(-24*open)+' 385 277)');
        a.gape.setAttribute('d','M212 281L385 276L'+(220+open*17)+' '+(286+open*72)+'Z');
        a.brows.setAttribute('transform','translate(0 '+(-16*open)+')');
      }
      if(i<curve.length)speechFrame=requestAnimationFrame(frame);
      else document.body.classList.remove('talking');
    }
    speechFrame=requestAnimationFrame(frame);
  }

  function strike(bird,number,onImpact){
    const actor=actors.find(a=>a.bird===bird);
    const rect=actor.face.getBoundingClientRect(),box=bird.getBoundingClientRect();
    const x=rect.left+rect.width*.52,y=rect.top+rect.height*.54;
    const side=x<110?1:x>innerWidth-110?-1:number%2?1:-1;
    const w=Math.max(92,Math.min(258,box.width*.56));
    const arm=document.getElementById('glove-art').content.firstElementChild.cloneNode(true);
    arm.style.cssText='left:'+x+'px;top:'+y+'px;width:'+w+'px';
    document.body.append(arm);
    const pose=(dx,dy,s,angle)=>'translate('+dx*side*w+'px,'+dy*w+'px) rotate('+angle*side+'deg) scale('+side*s+','+s+')';
    if(!reduced.matches){
      arm.animate([
        {transform:pose(.92,1.5,1.45,-42),opacity:0},
        {transform:pose(.57,.81,1.18,-36),opacity:1,offset:.14},
        {transform:pose(0,0,.79,-18),offset:.31},
        {transform:pose(.015,.02,.86,-14),offset:.39},
        {transform:pose(.28,.56,1.08,-19),opacity:1,offset:.66},
        {transform:pose(.82,1.75,1.4,-32),opacity:0}
      ],{duration:425,easing:'linear',fill:'both'});
    }else arm.style.transform=pose(0,0,.75,-14);
    setTimeout(()=>arm.remove(),reduced.matches?125:430);
    setTimeout(()=>{
      if(!bird.getClientRects().length||bird.closest('[inert]'))return;
      impactUntil=performance.now()+260;
      onImpact(x,y,side);
      // After hours it takes the punch without moving.
      if(window.Late?.on)return;
      for(const a of actors){
        if(!a.bird.getClientRects().length)continue;
        a.svg.classList.add('struck');
        clearTimeout(a.recover);
        a.recover=setTimeout(()=>a.svg.classList.remove('struck'),280);
        if(reduced.matches)continue;
        a.recoil.getAnimations().forEach(anim=>anim.cancel());
        a.recoil.animate([
          {transform:'none'},
          {transform:'translate('+(-62*side)+'px,-20px) rotate('+(-14*side)+'deg) scale(.95,.88)',offset:.17},
          {transform:'translate('+(-30*side)+'px,-32px) rotate('+(-8*side)+'deg)',offset:.45},
          {transform:'rotate('+(4*side)+'deg)',offset:.77},
          {transform:'none'}
        ],{duration:450,easing:'ease-out'});
        a.phone.animate([{rotate:'0deg'},{rotate:'13deg',translate:'26px -18px'},{rotate:'0deg',translate:'0 0'}],410);
      }
    },reduced.matches?0:132);
  }
  window.Pigeon={talk,strike};
})();
