const zone='America/Chicago';
const local=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
  hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const display=new Intl.DateTimeFormat('en-US',{timeZone:zone,month:'short',day:'numeric',year:'numeric',
  hour:'numeric',minute:'2-digit',timeZoneName:'short'});
export const describe=ms=>display.format(ms);
function parts(ms){
  const p=Object.fromEntries(local.formatToParts(ms).map(x=>[x.type,x.value]));
  return p.year+'-'+p.month+'-'+p.day+'T'+p.hour+':'+p.minute;
}
export function midnight(now=Date.now()){
  const day=Date.parse(parts(now).slice(0,10)+'T00:00Z');
  return new Date(day+86400000).toISOString().slice(0,10)+'T00:00';
}
export function central(value){
  // Round-trip through Chicago so DST gaps are rejected. For the repeated
  // hour in November the confirmation shows the first occurrence (CDT).
  for(const offset of ['-05:00','-06:00']){
    const ms=Date.parse(value+offset);
    if(Number.isFinite(ms)&&parts(ms)===value)return ms;
  }
  throw Error('Choose a valid date and time in Central time.');
}
export async function calendar(user,action,data={}){
  const token=await user.getIdToken();
  const r=await fetch('https://jaxxed-updates.jaxxed4rea1-business.workers.dev/calendar',{
    method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action,...data}),
    redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30000)
  });
  if(r.status===403)throw Error('Sign in with the owner account.');
  if(r.status===400)throw Error((await r.json()).error);
  if(!r.ok)throw Error('Release calendar unavailable. Refresh before retrying.');
  return r.json();
}
export async function themeTitle(user){
  try{
    let theme=window.top.__jxPreview;
    if(!theme){
      const token=await user.getIdToken();
      const r=await fetch('https://jaxxed-season.jaxxed4rea1-business.workers.dev/preview',{
        method:'POST',headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(8000)
      });
      theme=await r.json();
    }
    return theme.greeting.replace(/!$/,'')+' '+theme.date.slice(0,4)+' · Menu theme';
  }catch{return 'Seasonal menu theme';}
}
