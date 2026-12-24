(() => {
'use strict';
const $=id=>document.getElementById(id);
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
const defaults='123456789*0#';
let stage,phase,source,answer,typed,receipt,errors,layout,remaining,duration,spent,last,paused,cut,ads,adAge,wrongAd,played,adTimes,mask,continueFn;
function home(){
  phase='home';$('play').hidden=true;$('home').hidden=false;$('pause').hidden=true;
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
function period(name,ms){phase=name;duration=remaining=ms;last=performance.now();display()}
function round(){
  paused=false;cut=ads=adAge=wrongAd=played=0;typed='';mask=false;
  $('night').hidden=$('ad').hidden=true;
  const [title,desc,len,read]=calls[stage-1];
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
  stats();period('read',read);keys();fx('ring');
}
function keys(){
  $('keys').replaceChildren(...layout.map((d,i)=>{
    const key=document.createElement('button');
    key.textContent=mask?'?':d;
    if(!mask&&'*#'.includes(d))key.className='trap';
    key.disabled=phase==='read';
    key.setAttribute('aria-label',mask?'Key '+(i+1):d);
    key.onclick=()=>press(d);
    return key;
  }));
}
function display(){
  const read=phase==='read',hold=phase==='hold';
  $('mode').textContent=read?(stage===12?'DECOY NUMBER':'MEMORIZE'):hold?'HANDS OFF':'DIAL • '+(remaining/1000).toFixed(1)+'s';
  $('digits').textContent=read?source:hold?'HOLD':typed+'·'.repeat(answer.length-typed.length);
  $('time').firstElementChild.style.transform='scaleX('+Math.max(0,remaining/duration)+')';
  $('time').style.color=hold||remaining<1300?'#ff686c':'#99ffab';
}
function dial(){
  if([2,5,6,10,12].includes(stage))shuffle(layout);
  mask=stage===9;
  if([3,8,12].includes(stage))blackout(stage===3?1550:900);
  period('dial',calls[stage-1][4]);keys();
}
function blackout(ms){cut=ms;$('night').hidden=false}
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
  close.onclick=()=>{ad.hidden=true;fx('key')};
  bait.onclick=()=>{remaining-=1100;title.textContent='THANKS! −1.1s';wrongAd++;fx('fail');if(wrongAd>=2)ad.hidden=true};
  ad.replaceChildren(title,photo,...shuffle([close,bait]));
  ad.style.transform='rotate('+pick([-7,6,-4,4])+'deg)';
}
function press(d){
  if(paused||cut||!$('ad').hidden)return;
  if(phase==='hold')return fail('You touched the keypad while on hold.');
  if(phase!=='dial')return;
  if(remaining<=0)return fail('Time ran out.');
  if(d!==answer[typed.length])return fail('You pressed '+d+'. Digit '+(typed.length+1)+' was '+answer[typed.length]+'.');
  typed+=d;display();
  if(typed.length===answer.length)return success();
  fx('key');
  if(stage===6||stage===10){shuffle(layout);keys()}
  if(stage===7&&typed.length===2){period('hold',800+rand(650));keys()}
  if(stage===11&&typed.length===3)blackout(650);
}
function panel(stamp,title,detail,action,fn,end=false){
  $('stamp').textContent=stamp;$('headline').textContent=title;$('detail').textContent=detail;
  $('next').textContent=action;$('quit').hidden=end;
  continueFn=fn;$('switchboard').inert=true;$('shade').hidden=false;$('next').focus();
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
    $('mode').textContent='CONNECTED';$('digits').textContent='✓';remaining=720;last=performance.now();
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
  if(paused||!$('shade').hidden||phase==='home')return;
  const dt=Math.max(0,now-last);last=now;remaining-=dt;spent+=dt;stats();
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
    if(cut>0){cut=Math.max(0,cut-dt);if(!cut)$('night').hidden=true}
    if(!cut&&$('ad').hidden&&ads<adTimes.length&&played>=adTimes[ads]){ads++;popup()}
    if(!$('ad').hidden&&(adAge+=dt)>2450)$('ad').hidden=true;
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
