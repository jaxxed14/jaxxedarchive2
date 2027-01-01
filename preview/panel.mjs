import {catalog,compose,draft,github,publish} from './releases.mjs';
import {calendar,central,describe,midnight,themeTitle} from './calendar.mjs';

export function attach({owner,user,key}) {
  const $=id=>document.getElementById(id);
  const section=$('releaseSection'), list=$('releaseList'), note=$('releaseNote');
  const refresh=$('releaseRefresh'), send=$('releasePublish'), link=$('releaseOpen');
  const schedule=$('releaseSchedule'), when=$('releaseWhen'), jobs=$('releaseJobs');
  let updates=[], state={jobs:[]}, theme='', generation=0, busy=false, timer;
  const checked=()=>updates.filter((u,i)=>list.querySelectorAll('input')[i]?.checked);
  const pending=j=>['scheduled','publishing'].includes(j.status);
  const hint=text=>{
    const el=document.createElement('div');el.className='hint';el.textContent=text;return el;
  };
  function time(){
    try{$('releaseTime').textContent=describe(central(when.value))+' · Runs even when this tab is closed.';}
    catch(e){$('releaseTime').textContent=e.message;}
  }
  when.oninput=time;
  $('releaseMidnight').onclick=()=>{when.value=midnight();time();};
  function summary(){
    const chosen=checked();
    const blocked=state.jobs.some(j=>pending(j)&&chosen.some(u=>j.ids.includes(u.id)));
    refresh.disabled=busy;
    send.disabled=schedule.disabled=busy||!chosen.length||blocked;
    send.textContent=chosen.length?'Publish selected ('+chosen.length+')':'Publish selected';
    link.href='/preview/'+(chosen.length?'#updates='+chosen.map(u=>u.id).join(','):'');
    link.textContent=chosen.length?'Preview selected':'Open preview';
    for(const input of section.querySelectorAll('#releaseList input,#releaseJobs button'))input.disabled=busy;
    if(blocked)note.textContent='Cancel the current schedule to change the time or publish now.';
    try{compose(chosen);}catch(e){note.textContent=e.message;send.disabled=schedule.disabled=true;}
  }
  function draw(){
    list.replaceChildren();jobs.replaceChildren();
    for(const u of updates){
      const item=document.createElement('div'), label=document.createElement('label');
      const toggle=document.createElement('input');
      toggle.type='checkbox';
      label.append(toggle,document.createTextNode(u.title));
      item.append(label);
      if(u.id==='season')item.append(hint('Ready to release directly. No GitHub key needed.'));
      else{
        const details=document.createElement('details'), count=document.createElement('summary');
        count.textContent=u.files.length+' file'+(u.files.length===1?'':'s');
        const lines=document.createElement('div');
        lines.textContent=u.files.map(f=>(!f.after?'Remove ':!f.before?'Add ':'Change ')+f.path).join('\n');
        details.append(count,lines);item.append(details);
      }
      if(u.requires.length)item.append(hint('Requires '+u.requires.map(id=>updates.find(x=>x.id===id)?.title||'an earlier update').join(', ')));
      list.appendChild(item);
    }
    clearTimeout(timer);
    const waiting=state.jobs.filter(pending).sort((a,b)=>a.at-b.at);
    for(const job of [...waiting,...state.jobs.filter(j=>!pending(j)).reverse()]){
      const item=document.createElement('div');
      const titles=job.ids.includes('season')?[theme,...job.titles]:job.titles;
      item.textContent=titles.join(', ');
      const status={published:'Published',scheduled:'Scheduled',publishing:'Publishing',failed:'Failed'}[job.status];
      item.append(hint(status+' · '+describe(job.at)));
      if(job.error)item.append(hint(job.error));
      if(job.status==='scheduled'){
        const button=document.createElement('button');button.type='button';button.className='btn';
        button.textContent='Cancel schedule';
        button.onclick=()=>run('cancel',job);
        item.append(button);
      }
      jobs.append(item);
    }
    if(waiting.length)timer=setTimeout(()=>load(),Math.min(2147483000,Math.max(5000,waiting[0].at-Date.now()+1500)));
    summary();
  }
  async function load(){
    if(!owner()||busy)return;
    const mine=++generation,current=user();
    updates=[];state={jobs:[]};draw();
    if(!when.value)$('releaseMidnight').click();
    note.textContent='Checking private updates…';refresh.disabled=true;
    try{
      const [data,calendarState,title]=await Promise.all([catalog(current).catch(e=>e),calendar(current,'list'),themeTitle(current)]);
      if(mine!==generation||!owner())return;
      state=calendarState;theme=title;
      updates=Array.isArray(data)?data:[];
      if(!state.live)updates.push({id:'season',title,requires:[],files:[]});
      draw();
      note.textContent=data instanceof Error?data.message:updates.length?'Select updates to publish now or schedule.':'No unpublished updates.';
    }catch(e){if(mine===generation)note.textContent=e.message;}
    finally{if(mine===generation)refresh.disabled=false;}
  }
  async function run(action,job){
    if(!owner()||busy)return;
    const selected=checked(),current=user(),mine=generation;
    const files=selected.filter(u=>u.id!=='season'),ids=selected.map(u=>u.id);
    const token=files.length&&action!=='cancel'?key():undefined;
    const active=()=>mine===generation&&owner()&&user()===current&&(!token||token===key());
    const status=text=>{if(active())note.textContent=text;};
    let at,question,sha;
    if(action==='cancel')question='Cancel the release scheduled for '+describe(job.at)+'?';
    else{
      if(!selected.length)return;
      if(files.length&&!token){status('Save your GitHub upload key under Effects first.');return;}
      try{
        const plan=compose(files),removed=[...plan.values()].filter(f=>!f.after);
        if(action==='schedule'){
          at=central(when.value);
          if(at<=Date.now())throw Error('Choose a future time.');
          question='Schedule publication for '+describe(at)+'?';
          if(files.length)question+='\n\nCloudflare will store an encrypted copy of your GitHub key for this release until it runs or is canceled. GitHub Pages may take a few minutes to refresh.';
        }else question='Publish to the public site now?';
        question+='\n\n'+selected.map(u=>u.title).join('\n')+(removed.length?'\n\nFiles to remove\n'+removed.map(f=>f.path).join('\n'):'');
      }catch(e){status(e.message);return;}
    }
    if(!window.confirm(question)||!active())return;
    busy=true;summary();status('Working…');
    try{
      if(action==='publish'){
        if(files.length){
          sha=await publish(files,github(token,active),file=>draft(current,file),status);
          if(!active())return;
          updates=updates.filter(u=>!files.includes(u)).map(u=>({...u,requires:u.requires.filter(id=>!ids.includes(id))}));
        }
        if(ids.includes('season')){
          const result=await calendar(current,'publishTheme');
          if(!active())return;
          state=result;updates=updates.filter(u=>u.id!=='season');
        }
        status(sha?'Published to main ('+sha.slice(0,7)+'). Allow a minute or two for the site to refresh.':'Theme published. Open menus will refresh within a minute.');
      }else{
        const result=await calendar(current,action,job?{id:job.id}:{ids,at,token});
        if(!active())return;
        state=result;
        status(job?'Schedule canceled. Updates remain private.':'Scheduled for '+describe(at)+'.');
      }
      draw();
    }catch(e){
      if(sha)draw();
      status((sha?'Files published. Check theme status. ':'')+e.message);
    }finally{busy=false;summary();}
  }
  refresh.onclick=load;list.onchange=()=>{note.textContent='';summary();};
  send.onclick=()=>run('publish');schedule.onclick=()=>run('schedule');
  return {load,reset(){
    generation++;clearTimeout(timer);updates=[];state={jobs:[]};theme='';list.replaceChildren();jobs.replaceChildren();
    note.textContent='';section.classList.add('hidden');summary();
  }};
}
