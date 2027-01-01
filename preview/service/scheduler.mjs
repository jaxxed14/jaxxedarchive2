import {store} from './store.mjs';
import {checkBytes,compose,github,publish,validPath} from '../releases.mjs';

const pending = job => job.status==='scheduled' || job.status==='publishing';
const empty = () => ({live:false,jobs:[]});
const json = (body,status=200) => Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const fail = message => {throw new RangeError(message);};
const idsOf = job => job.ids.filter(id=>id!=='season');
const snapshot = async data => Array.from(new Uint8Array(await crypto.subtle.digest(
  'SHA-256',new TextEncoder().encode(JSON.stringify(data))))).join('-');

function finish(record,job,error){
  delete job.sealed;
  delete job.deadline;
  job.status=error?'failed':'published';
  if(error)job.error=error;
  else if(job.ids.includes('season'))record.live=true;
}

async function selection(drafts,api,ids) {
  const [catalog,history]=await Promise.all([drafts.catalog(),api('/contents/preview/published.json?ref=main')]);
  const seen=new Set(JSON.parse(atob(history.content)));
  const updates=catalog.filter(u=>ids.includes(u.id)&&!seen.has(u.id))
    .map(u=>({...u,requires:u.requires.filter(id=>!seen.has(id))}));
  if(updates.length!==ids.length)fail('The private updates changed. Refresh and reselect them.');
  for(const file of compose(updates).values()){
    if(!validPath(file.path))fail('Unsupported file in selection.');
  }
  return updates;
}

// One durable calendar per website. Network calls run outside transactions.
// Stored credentials never go into the owner response or alarm history.
export class ReleaseCalendar {
  constructor(ctx,env){
    this.storage=ctx.storage;
    this.env=env;
  }
  async change(edit){
    return this.storage.transaction(async tx=>{
      const record=await tx.get('calendar')||empty();
      const result=edit(record,Date.now());
      const active=record.jobs.filter(pending);
      record.jobs=[...active,...record.jobs.filter(j=>!pending(j)).slice(-5)];
      await tx.put('calendar',record);
      if(active.length)await tx.setAlarm(Math.min(...active.map(j=>j.deadline||j.at)));
      else await tx.deleteAlarm();
      return result;
    });
  }
  async fetch(request){
    if(new URL(request.url).pathname==='/season'){
      const record=await this.storage.get('calendar')||empty();
      const next=record.jobs.find(j=>pending(j)&&j.ids.includes('season'));
      // A theme-only release is gated directly by server time, even if
      // Cloudflare wakes the alarm late. A batch waits for its Git commit.
      if(record.live || (next && next.ids.length===1 && next.at<=Date.now()))return json({live:true});
      return json({live:false,wait:next?Math.max(1000,Math.min(60000,next.at-Date.now())):60000});
    }
    try {
      const body=await request.json();
      if(body.action==='schedule'){
        const {ids,at,token}=body;
        if(!Array.isArray(ids)||!ids.length||new Set(ids).size!==ids.length||
          ids.some(id=>typeof id!=='string'||!(/^[a-f0-9]{32}$/.test(id)||id==='season')))fail('Select updates first.');
        if(!Number.isSafeInteger(at)||at<=Date.now())fail('Choose a future time.');
        const job={id:crypto.randomUUID(),at,ids,status:'scheduled',titles:[]};
        const files=idsOf(job);
        if(files.length){
          if(!token||typeof token!=='string')fail('Save a GitHub upload key under Effects first.');
          const drafts=await store(this.env);
          const selected=await selection(drafts,github(token,()=>true,true),files);
          job.titles=selected.map(u=>u.title);
          job.snapshot=await snapshot(selected);
          job.sealed=await drafts.seal(job.id,token);
        }
        await this.change((record,now)=>{
          if(at<=now)fail('Choose a future time.');
          if(record.live&&ids.includes('season'))fail('The theme is already live.');
          if(record.jobs.some(j=>pending(j)&&j.ids.some(id=>ids.includes(id))))fail('Already scheduled. Cancel the existing schedule first.');
          if(record.jobs.filter(pending).length>=20)fail('The calendar has 20 pending releases.');
          record.jobs.push(job);
        });
      }else if(body.action==='cancel'){
        await this.change((record,now)=>{
          const job=record.jobs.find(j=>j.id===body.id);
          if(job?.status!=='scheduled'||job.at<=now)fail('This release is no longer pending. Refresh the panel.');
          record.jobs=record.jobs.filter(j=>j!==job);
        });
      }else if(body.action==='publishTheme'){
        await this.change(record=>{
          if(record.jobs.some(j=>pending(j)&&j.ids.includes('season')))fail('Cancel the scheduled theme first.');
          record.live=true;
        });
      }else if(body.action!=='list')fail('Unknown calendar action.');
      const record=await this.storage.get('calendar')||empty();
      return json({live:record.live,jobs:record.jobs.map(({id,ids,at,status,titles,error,commit})=>
        ({id,ids,at,status,titles,error,commit}))});
    }catch(e){
      return json({error:e instanceof RangeError?e.message:'Could not update the calendar. Check your selection and GitHub access.'},400);
    }
  }
  async alarm(){
    const task=await this.change((record,now)=>{
      for(const job of record.jobs){
        if(job.status==='publishing'&&job.deadline<=now)finish(record,job,'Publication interrupted. Check main before retrying.');
        if(job.status==='scheduled'&&job.at<=now&&!idsOf(job).length)finish(record,job);
      }
      const next=record.jobs.filter(j=>j.status==='scheduled'&&j.at<=now).sort((a,b)=>a.at-b.at)[0];
      if(next){
        next.status='publishing';
        next.deadline=now+5*60000;
        return next;
      }
    });
    if(!task)return;
    let commit,error;
    try{
      const drafts=await store(this.env);
      const api=github(await drafts.token(task),()=>true,true);
      const updates=await selection(drafts,api,idsOf(task));
      if(await snapshot(updates)!==task.snapshot)fail('The selection changed. Review and reschedule it.');
      commit=await publish(updates,api,async file=>{
        const data=await drafts.bytes('/'+file.source);
        return checkBytes(file,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
      },()=>{});
    }catch(e){
      error=e instanceof RangeError || /^(GitHub |Check the saved GitHub key|Live file changed|Already published)/.test(e.message)
        ? e.message : 'Publication failed. Check the preview and your GitHub key before trying again.';
    }
    await this.change(record=>{
      const job=record.jobs.find(j=>j.id===task.id);
      if(job?.status!=='publishing')return;
      if(commit)job.commit=commit;
      finish(record,job,error);
    });
  }
}
