import test from 'node:test';
import assert from 'node:assert/strict';
import {central,midnight} from '../calendar.mjs';
import {ReleaseCalendar} from './scheduler.mjs';
import {serve} from './worker.mjs';

test('Central midnight follows the website calendar and daylight saving',()=>{
  assert.equal(midnight(Date.parse('2027-01-01T03:00Z')),'2027-01-01T00:00');
  assert.equal(central('2027-01-01T00:00'),Date.parse('2027-01-01T06:00Z'));
  assert.equal(central('2027-07-01T00:00'),Date.parse('2027-07-01T05:00Z'));
  assert.throws(()=>central('2027-03-14T02:30'));
  assert.equal(central('2027-11-07T01:30'),Date.parse('2027-11-07T06:30Z'));
});

function calendar(){
  const storage={
    transaction(fn){return fn(this);},
    get(){return structuredClone(this.data);},
    put(_,value){this.data=structuredClone(value);},
    setAlarm(time){this.next=time;},
    deleteAlarm(){this.next=null;}
  };
  const service=new ReleaseCalendar({storage},{});
  const call=async(body,status=200)=>{
    const r=await service.fetch(new Request('https://test/manage',{method:'POST',body:JSON.stringify(body)}));
    assert.equal(r.status,status);
    return r.json();
  };
  const live=async()=> (await (await service.fetch(new Request('https://test/season'))).json()).live;
  return {call,live,storage,service};
}

test('theme stays private until server time, including a delayed alarm',async t=>{
  const at=Date.parse('2027-01-01T06:00Z');
  t.mock.timers.enable({apis:['Date'],now:at-5000});
  const {call,live,service,storage}=calendar();
  const plan={action:'schedule',ids:['season'],at};
  await call({...plan,at:at-6000},400);
  await call(plan);assert.equal(storage.next,at);
  await call(plan,400);
  await call({action:'publishTheme'},400);
  t.mock.timers.tick(4999);assert.equal(await live(),false);
  t.mock.timers.tick(1);assert.equal(await live(),true);
  await service.alarm();
  assert.equal(storage.next,null);
  assert.equal((await call({action:'list'})).jobs[0].status,'published');
  assert.equal(await live(),true);
});

test('cancellation leaves theme private and manual publishing needs no key',async()=>{
  const {call,live,storage}=calendar();
  const {jobs}=await call({action:'schedule',ids:['season'],at:Date.now()+60000});
  await call({action:'cancel',id:jobs[0].id});
  assert.equal(storage.next,null);
  assert.equal(await live(),false);
  await call({action:'publishTheme'});
  assert.equal(await live(),true);
});

test('no calendar access for guests or other accounts',async()=>{
  for(const uid of [null,'admin']){
    const r=await serve(new Request('https://test/calendar',{method:'POST',headers:{Origin:'https://jaxxedarchive.com'},
      body:JSON.stringify({action:'publishTheme'})}),{},async()=>({uid}));
    assert.equal(r.status,403);
  }
});
