(() => {
'use strict';
const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function motion(el,frames,ms=230,delay=0,ease='cubic-bezier(.2,.78,.26,1)'){
  if(!el||reduced.matches||!el.animate)return;
  return el.animate(frames,{duration:ms,delay,easing:ease,fill:'backwards'});
}
function rise(el,delay=0){
  motion(el,[{opacity:0,translate:'0 18px'},{opacity:1,translate:'0 0'}],230,delay);
}
function bounce(el){
  motion(el,[{scale:'.94'},{scale:'1.045',offset:.55},{scale:'1'}],180);
}
function shake(el){
  motion(el,[-6,6,-4,4,-2,0].map(x=>({translate:x+'px 0'})),255,0,'ease-in-out');
}
// A visual copy can leave while the real control is already inactive.
function dismiss(el){
  if(el.hidden)return;
  if(reduced.matches||!el.animate){el.hidden=true;return}
  const copy=el.cloneNode(true);
  copy.removeAttribute('id');copy.className='leaving '+el.id+'-copy';
  copy.inert=true;copy.setAttribute('aria-hidden','true');
  copy.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
  el.after(copy);el.hidden=true;
  const anim=motion(copy,[{opacity:1},{translate:'18px -35px',scale:'.86',rotate:'6deg',opacity:0}],160);
  anim.onfinish=anim.oncancel=()=>copy.remove();
}
const rand=n=>Math.floor(Math.random()*n);
const pick=a=>a[rand(a.length)];
const shuffle=a=>{for(let j=a.length-1;j>0;j--){const k=rand(j+1);[a[j],a[k]]=[a[k],a[j]]}return a};
const get=k=>{try{return localStorage.getItem('hold.'+k)}catch{return null}};
function save(k,v){try{localStorage.setItem('hold.'+k,v)}catch{}}
let sound=get('sound')!=='off',best=Number(get('best'))||0;
const clips=Object.fromEntries(['ring','key','fail','pass'].map(k=>[k,new Audio(k+'.mp3')]));
function fx(k){
  if(!sound)return;
  const clip=clips[k];clip.volume=k==='key'?.32:.45;
  clip.currentTime=0;clip.play().catch(()=>{});
}
function audioLabel(){
  $('sound').textContent='Sound: '+(sound?'on':'off');
  $('sound').setAttribute('aria-pressed',String(sound));
}
$('sound').onclick=()=>{
  sound=!sound;save('sound',sound?'on':'off');
  Object.values(clips).forEach(c=>c.pause());audioLabel();fx('key');
};
audioLabel();
const calls=[
 ['Orientation','Remember the digits. Tap them in order when the screen says DIAL.',3,3000,9000],
 ['Rewiring','Same job. The keys move as soon as the number disappears.',4,2450,7800],
 ['Power outage','Keep the number in your head through the blackout. The clock keeps running.',4,2100,7200],
 ['A quick survey','Close the interruption. The green button wastes your time.',4,2000,7300],
 ['Wrong way','Dial the number backwards. The keypad has been reorganized.',4,2300,6600],
 ['Hot desk','All the keys move after every correct digit. Enjoy.',4,2100,8200],
 ['On hold','Wait for DIAL. If you touch a key during HOLD, you lose.',5,2400,6800],
 ['Budget cuts','Skip every zero. Close the pop-up. Survive the power cut.',6,2550,7400],
 ['Night shift','Memorize the keypad too. The labels disappear when you dial.',4,3200,7000],
 ['Restructuring','Backwards. The keys shuffle after every tap. Yes, both.',5,2700,9000],
 ['Keep the receipt','Dial normally. Remember this number for the next call too.',5,2500,7900],
 ['Exit interview','Ignore the new number. Dial call 11 BACKWARDS. Good luck.',5,1800,9700]
];
const comments=['You have one job.','I fixed the layout.','We saved $0.03.','This is mandatory.','Think backwards.','We value flexibility.','Patience is unpaid.','Zeros cost extra.','Ink is expensive.','Embrace change.','Write nothing down.','I never said you could leave.'];
// The briefing is untimed. Keep each rule in the player's sightline during input.
const guides=[
 ['Dial in order','Memorize the number before it disappears.','When you see DIAL, tap those digits on the keypad in the same order.','427 → 427','Tap in order'],
 ['Find the keys','Memorize the four digits.','The keys will shuffle. Find each digit and tap in the original order.','Read the labels, not the positions.','Shuffled keys • tap in order'],
 ['Lights out','Memorize the number before the screen goes dark.','Wait for the lights to return, then dial in order.','The timer keeps running in the dark.','Wait out the blackout'],
 ['Close the pop-up','Remember the number. A pop-up will cover the keys.','Tap × Close, then finish dialing in order.','Green buttons steal time.','Tap × Close • dial in order'],
 ['Dial backwards','Memorize the number. The keys will shuffle.','Start with the last digit and work back to the first.','4832 → 2384','Last digit first'],
 ['Moving keys','Remember the number in order.','After every tap, find the next digit again. All the keys move.','The number stays the same.','Keys move after each tap'],
 ['Hands off','Memorize the number. Watch for HOLD before and during dialing.','Only tap when you see DIAL. Stop immediately on HOLD.','HOLD = do not touch','Stop on HOLD'],
 ['Skip the zeros','Memorize only the digits that aren’t zero.','Wait out the blackout, close the pop-up and dial in order.','507028 → 5728','Skip every 0'],
 ['Learn the layout','Memorize the number AND where its keys are.','The labels turn into question marks. Tap the same positions in order.','The keys stay put.','Tap the positions from memory'],
 ['Reverse shuffle','Memorize the number and dial it backwards.','The keys move after every tap. Find each digit again.','25914 → 41952','Backwards • keys move'],
 ['Remember it twice','Memorize the number and dial it in order.','Keep it in your head after you finish. You’ll need it again on call 12.','Do not forget this number.','Save this number for call 12'],
 ['One last trick','Ignore the number you’re about to see. It’s a decoy.','Dial the number from call 11 backwards. Close any pop-ups.','Use the PREVIOUS number.','Call 11 • backwards']
];
const defaults='123456789*0#';
let stage,phase,source,answer,typed,receipt,errors,layout,remaining,duration,spent,last,paused,cut,ads,adAge,wrongAd,played,adTimes,mask,continueFn;
function home(){
  phase='home';rise($('home'));$('play').hidden=true;$('home').hidden=false;$('pause').hidden=true;
  $('record').textContent='Best: '+best+'/12 calls  ·  Sound optional';
}
function stats(){
  $('best').textContent='Best '+best+'/12';
  $('misses').textContent='Errors '+errors;
  $('elapsed').textContent=Math.floor(spent/60000)+':'+String(Math.floor(spent/1000)%60).padStart(2,'0');
}
function begin(){
  $('home').hidden=true;$('play').hidden=false;$('pause').hidden=false;
  stage=1;spent=errors=0;receipt='';round();
}
function period(name,ms){phase=name; $('hint').textContent=name==='hold'?'Do not tap yet':guides[stage-1][4];$('hint').classList.toggle('stop',name==='hold');duration=remaining=ms;last=performance.now();display()}
function round(){
  paused=false;cut=ads=adAge=wrongAd=played=0;typed='';mask=false;
  $('night').hidden=$('ad').hidden=true;
  const [title,desc,len]=calls[stage-1];
  source=Array.from({length:len},()=>String(1+rand(9))).join('');
  if(stage===8)source=shuffle([...source.slice(0,4),'0','0']).join('');
  if(stage===11)receipt=source;
  answer=stage===12?receipt:source.replaceAll('0','');
  if([5,10,12].includes(stage))answer=[...answer].reverse().join('');
  $('call').textContent='CALL '+String(stage).padStart(2,'0')+' / 12';
  $('track').innerHTML=calls.map((_,i)=>'<b class="'+(i<stage-1?'ok':i===stage-1?'here':'')+'"></b>').join('');
  $('rule').textContent=title;$('desc').textContent=desc;$('remark').textContent=comments[stage-1];
  layout=[...defaults];if(stage===9)shuffle(layout);
  adTimes=({4:[250],8:[1600],11:[400,3950],12:[1250,4450]})[stage]||[];
  phase='brief';stats();
  $('console').hidden=true;$('brief').hidden=false;$('pause').hidden=true;
  const [goal,watch,act,example,hint]=guides[stage-1];
  $('introTag').textContent=stage===1?'HOW TO PLAY':'CALL '+stage+' • NEW RULE';
  $('goal').textContent=goal;
  $('watch').textContent=watch;$('do').textContent=act;
  $('exampleLabel').textContent=example.includes('→')?'EXAMPLE':'REMEMBER';
  $('example').textContent=example;
  $('hint').textContent=hint;
  $('ready').textContent='Start call '+stage+' →';
  rise($('brief'));
  [...$('brief').children].forEach((el,i)=>rise(el,35+i*42));
  bounce(document.querySelector('#track .here'));
  motion(document.querySelector('.boss img'),[{scale:'1.16',rotate:'-4deg'},{scale:'1',rotate:'0deg'}],400);
  $('ready').focus({preventScroll:true});
}
$('leave').onclick=home;
$('ready').onclick=()=>{
  if(phase!=='brief'||locked)return;
  $('brief').hidden=true;$('console').hidden=false;$('pause').hidden=false;
  period('read',calls[stage-1][3]);
  reveal=reduced.matches?0:340;
  keys();fx('ring');
  rise(document.querySelector('.lcd'));rise($('hint'),55);
  motion($('digits'),[{opacity:0,scale:'.76',translate:'0 12px'},{opacity:1,scale:'1.05',translate:'0 0',offset:.72},{scale:'1'}],280,40);
  [...$('keys').children].forEach((el,i)=>rise(el,12*i));
  motion(document.querySelector('.boss img'),[-3,3,-2,2,0].map(x=>({rotate:x+'deg'})),390);

}
let reveal=0;
function keys(){
  const old=new Map();
  if(phase==='dial'&&!reduced.matches){
    for(const key of $('keys').children)old.set(key.textContent,key.getBoundingClientRect());
  }
  $('keys').replaceChildren(...layout.map((d,i)=>{
    const key=document.createElement('button');
    key.textContent=mask?'?':d;
    if(!mask&&'*#'.includes(d))key.className='trap';
    key.disabled=phase==='read';
    key.setAttribute('aria-label',mask?'Key '+(i+1):d);
    key.onclick=()=>press(d);
    return key;
  }));
  if(old.size){
    for(const key of $('keys').children){
      const from=old.get(key.textContent),to=key.getBoundingClientRect();
      if(!from){bounce(key);continue}
      const x=from.left-to.left,y=from.top-to.top;
      if(x||y)motion(key,[{translate:x+'px '+y+'px',scale:'.87'},{translate:'0 0',scale:'1'}],175);
    }
  }
}
function display(){
  const read=phase==='read',hold=phase==='hold';
  $('mode').textContent=read?(stage===12?'DECOY NUMBER':'MEMORIZE'):hold?'HOLD • HANDS OFF':'DIAL • '+(remaining/1000).toFixed(1)+'s';
  $('digits').textContent=read?source:hold?'HOLD':typed+'·'.repeat(answer.length-typed.length);
  $('time').firstElementChild.style.transform='scaleX('+Math.max(0,remaining/duration)+')';
  $('time').style.color=hold||remaining<1300?'#ff686c':'#99ffab';
}
function dial(){
  if([2,5,6,10,12].includes(stage))shuffle(layout);
  mask=stage===9;
  if([3,8,12].includes(stage))blackout(stage===3?1550:900);
  period('dial',calls[stage-1][4]);keys();bounce($('hint'));rise($('mode'));
}
function blackout(ms){cut=ms;$('night').hidden=false;motion($('night'),[{opacity:0},{opacity:1}],120);rise($('night').querySelector('span'),130)}
function popup(){
  const ad=$('ad');ad.hidden=false;adAge=0;wrongAd=0;
  const bread=stage===4||stage===12&&ads===2||stage===11&&ads===1;
  const titles=bread?['URGENT: BREAD','TOAST IS CALLING','CAN YOU HEAR ME?']:['FREE PIGEON','IS THIS YOUR BOSS?','QUICK SURVEY','RATE MY TIE'];
  const photo=document.createElement('img');photo.src=bread?'bread.svg':'boss.svg';photo.alt=bread?'A panicked slice of toast':'The boss again';
  photo.style.objectPosition='50% '+pick([15,35,70])+'%';
  photo.style.filter='hue-rotate('+rand(360)+'deg)';
  const title=document.createElement('strong');title.textContent=pick(titles);
  const bait=document.createElement('button');bait.className='bait';bait.textContent=pick(['Yes please','Get help','Accept all']);
  const close=document.createElement('button');close.textContent='× Close';
  close.onclick=()=>{dismiss(ad);fx('key')};
  bait.onclick=()=>{remaining-=1100;title.textContent='THANKS! −1.1s';wrongAd++;fx('fail');shake(ad);if(wrongAd>=2)dismiss(ad)};
  ad.replaceChildren(title,photo,...shuffle([close,bait]));
  motion(ad,[{opacity:0,translate:'0 65px',scale:'.52',rotate:'-15deg'},{opacity:1,translate:'0 -5px',scale:'1.04',rotate:'2deg',offset:.74},{translate:'0 0',scale:'1',rotate:'0deg'}],270);
  ad.style.transform='rotate('+pick([-7,6,-4,4])+'deg)';
}
function press(d){
  if(paused||cut||!$('ad').hidden)return;
  if(phase==='hold')return fail('You touched the keypad while on hold.');
  if(phase!=='dial')return;
  if(remaining<=0)return fail('Time ran out.');
  if(d!==answer[typed.length])return fail('You pressed '+d+'. Digit '+(typed.length+1)+' was '+answer[typed.length]+'.');
  typed+=d;display();bounce($('digits'));
  if(typed.length===answer.length)return success();
  fx('key');
  if(stage===6||stage===10){shuffle(layout);keys()}
  if(stage===7&&typed.length===2){period('hold',800+rand(650));keys()}
  if(stage===11&&typed.length===3)blackout(650);
}
function panel(stamp,title,detail,action,fn,end=false){
  $('stamp').textContent=stamp;$('headline').textContent=title;$('detail').textContent=detail;
  $('next').textContent=action;$('quit').hidden=end;
  continueFn=fn;$('switchboard').inert=true;$('shade').hidden=false;
  motion($('shade'),[{opacity:0},{opacity:1}],150);
  motion($('panel'),[{translate:'0 60px',scale:'.88',rotate:'4deg'},{translate:'0 -5px',scale:'1.01',rotate:'-1deg',offset:.74},{translate:'0 0',scale:'1',rotate:'0deg'}],300);
  if(phase==='failed')shake(document.querySelector('.machine'));
  rise($('next'),95);$('next').focus();
}
function fail(reason){
  const target=Math.max(1,stage-(stage>=6?2:1));
  phase='failed';errors++;stats();fx('fail');
  panel('MISSED CALL '+stage+'  /  ERROR '+errors,pick(['You had one job.','Line dead.','Terrible.','Unacceptable.']),
    reason+' The answer was '+answer+'. '+(stage===1?'Try that again.':'Back to call '+target+'.'),
    'Retry call '+target+' ↻',()=>{stage=target;round()});
}
function success(){
  fx('pass');phase='passed';
  bounce(document.querySelector('.lcd'));
  const done=document.querySelector('#track .here');if(done){done.className='ok';bounce(done)}
  best=Math.max(best,stage);save('best',best);stats();
  if(stage===12){
    panel('12 / 12  •  SHIFT COMPLETE','You’re free.',
      'All calls connected in '+$('elapsed').textContent+' with '+errors+' errors. Your boss has been promoted for your hard work.',
      'Clock out ↗',home,true);
  }else if(stage===11){
    panel('11 / 12  •  PLEASE HOLD','Shift over*',
      '*One last thing. Management needs an exit interview. Hope you kept that number.',
      'Pick up ↗',()=>{stage++;round()});
  }else{
    $('hint').textContent=stage===11?'Remember that number!':'Call complete';$('mode').textContent='CONNECTED';$('digits').textContent='✓';remaining=720;last=performance.now();
  }
}
function pause(){
  if(!['read','hold','dial'].includes(phase)||paused)return;
  paused=true;Object.values(clips).forEach(c=>c.pause());
  panel('LINE SUSPENDED','On hold','The clock is stopped. Management is furious.','Resume ↗',()=>{last=performance.now();paused=false});
}
function resume(){if($('shade').hidden)return;$('shade').hidden=true;$('switchboard').inert=false;continueFn()}
$('next').onclick=resume;

$('quit').onclick=()=>{$('shade').hidden=true;$('switchboard').inert=false;paused=false;home()};
$('start').onclick=begin;$('pause').onclick=pause;
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!locked){if(paused)resume();else if($('shade').hidden)pause()}});
function tick(now){
  requestAnimationFrame(tick);
  if(paused||!$('shade').hidden||phase==='home'||phase==='brief')return;
  const dt=Math.max(0,now-last);last=now;
  if(phase==='read'&&reveal>0){reveal=Math.max(0,reveal-dt);return}
  remaining-=dt;spent+=dt;stats();
  if(phase==='passed'){if(remaining<=0){stage++;round()}return}
  if(remaining<=0){
    if(phase==='read'){
      if(stage===7){period('hold',1000+rand(1200));keys()}else dial();
    }else if(phase==='hold'){
      if(!typed)dial();else{period('dial',4100);keys()}
    }else fail('The line timed out.');
    return;
  }
  if(phase==='dial'){
    played+=dt;
    if(cut>0){cut=Math.max(0,cut-dt);if(!cut)dismiss($('night'))}
    if(!cut&&$('ad').hidden&&ads<adTimes.length&&played>=adTimes[ads]){ads++;popup()}
    if(!$('ad').hidden&&(adAge+=dt)>2450)dismiss($('ad'));
  }
  display();
}
// The shared lock is mounted outside the game. Keep input and the clock suspended underneath it.
let locked=false;
new MutationObserver(()=>{
  const on=!!document.querySelector('html > [role="alert"]');
  if(locked===on)return;
  locked=on;
  if(on)pause();
  for(const id of ['jx-home','jx-fs','shade'])$(id).inert=on;
  $('switchboard').inert=on||!$('shade').hidden;
}).observe(document.documentElement,{childList:true});
home();requestAnimationFrame(tick);
})();
