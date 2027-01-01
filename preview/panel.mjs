import {catalog, compose, draft, github, publish} from './releases.mjs';

export function attach({owner,user,key}) {
  const $=id=>document.getElementById(id);
  const section=$('releaseSection'), list=$('releaseList'), note=$('releaseNote');
  const refresh=$('releaseRefresh'), send=$('releasePublish'), link=$('releaseOpen');
  let updates=[], generation=0, publishing=false;
  const checked=()=>updates.filter((u,i)=>list.querySelectorAll('input')[i]?.checked);
  function summary(){
    const chosen=checked();
    send.disabled=publishing||!chosen.length;
    send.textContent=chosen.length?'Publish selected ('+chosen.length+')':'Publish selected';
    link.href='/preview/'+(chosen.length?'#updates='+chosen.map(u=>u.id).join(','):'');
    link.textContent=chosen.length?'Preview selected':'Open preview';
  }
  function draw(){
    list.replaceChildren();
    for(const u of updates){
      const item=document.createElement('div'), label=document.createElement('label');
      const toggle=document.createElement('input');
      toggle.type='checkbox';
      label.append(toggle,document.createTextNode(u.title));
      const details=document.createElement('details'), count=document.createElement('summary');
      count.textContent=u.files.length+' file'+(u.files.length===1?'':'s');
      details.append(count);
      const lines=document.createElement('div');
      lines.textContent=u.files.map(f=>(!f.after?'Remove ':!f.before?'Add ':'Change ')+f.path).join('\n');
      details.append(lines);
      if(u.requires.length){
        const hint=document.createElement('div');hint.className='hint';
        hint.textContent='Requires '+u.requires.map(id=>updates.find(x=>x.id===id)?.title||'an earlier update').join(', ');
        item.append(hint);
      }
      item.prepend(label,details);
      list.appendChild(item);
    }
    summary();
  }
  async function load(){
    if(!owner() || publishing)return;
    const mine=++generation;
    updates=[];draw();
    note.textContent='Checking private updates…';refresh.disabled=true;
    try{
      const data=await catalog(user());
      if(mine!==generation||!owner())return;
      updates=data;draw();
      note.textContent=data.length?'Only checked updates will go to the live site.':'No unpublished updates.';
    }catch(e){if(mine===generation)note.textContent=e.message;}
    finally{if(mine===generation)refresh.disabled=false;}
  }
  refresh.onclick=load;
  list.onchange=()=>{
    summary();note.textContent='';
    try{compose(checked());}catch(e){note.textContent=e.message;send.disabled=true;}
  };
  send.onclick=async()=>{
    const selected=checked(),current=user(),token=key(),mine=generation;
    if(!owner() || publishing || !selected.length)return;
    if(!token){note.textContent='Save your GitHub upload key under Effects first.';return;}
    const plan=compose(selected), removed=[...plan.values()].filter(f=>!f.after);
    const question='Publish '+plan.size+' files to the public site on main?\n\n'+selected.map(u=>u.title).join('\n')+
      (removed.length?'\n\nFiles to remove\n'+removed.map(f=>f.path).join('\n'):'');
    if(!window.confirm(question))return;
    const active=()=>mine===generation && owner() && user()===current && key()===token;
    const status=text=>{if(active())note.textContent=text;};
    publishing=true;refresh.disabled=send.disabled=true;
    for(const input of list.querySelectorAll('input'))input.disabled=true;
    status('Checking main for newer edits…');
    try{
      const sha=await publish(selected,github(token,active),file=>draft(current,file),status);
      if(!active())return;
      const ids=new Set(selected.map(u=>u.id));
      updates=updates.filter(u=>!ids.has(u.id)).map(u=>({...u,requires:u.requires.filter(id=>!ids.has(id))}));
      draw();
      status('Published to main ('+sha.slice(0,7)+'). Allow a minute or two for the site to refresh.');
    }catch(e){status(e.message);}
    finally{
      publishing=false;refresh.disabled=false;
      for(const input of list.querySelectorAll('input'))input.disabled=false;
      summary();
    }
  };
  return {
    load,
    reset(){generation++;updates=[];list.replaceChildren();note.textContent='';section.classList.add('hidden');summary();}
  };
}
