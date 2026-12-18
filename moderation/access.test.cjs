const test = require('node:test');
const assert = require('node:assert/strict');
const {DatabaseSync} = require('node:sqlite');
const fs = require('node:fs');
function database(){
  const sql = new DatabaseSync(':memory:');
  sql.exec(fs.readFileSync(__dirname+'/schema.sql','utf8'));
  return {prepare(query){
    const stmt=sql.prepare(query);
    let args=[];
    return {bind(...a){args=a;return this},first(col){return stmt.get(...args)[col]},
      all(){return {results:stmt.all(...args)}},run(){return stmt.run(...args)}};
  }};
}

test('verified IP links, shared address, alternate account and complete unban',async t=>{
  const {denied}=await import('./access.mjs');
  const bans={},db=database(),ip='192.0.2.1',other='192.0.2.2';
  t.mock.method(globalThis,'fetch',async url=>Response.json(bans[url.split('/').pop().split('.')[0]]||null));
  assert.equal(await denied(db,ip,'alice'),false);
  assert.equal(await denied(db,ip,'bob'),false);
  assert.notEqual(db.prepare('SELECT network FROM visits').first('network'),ip);
  bans.alice=Date.now();
  assert.equal(await denied(db,ip),true);
  assert.equal(await denied(db,ip,'alt'),true);
  assert.equal(await denied(db,other),false);
  assert.equal(await denied(db,other,'alice'),true);
  bans.bob=Date.now();
  delete bans.alice;
  assert.equal(await denied(db,other),false);
  assert.equal(await denied(db,ip),true);
  delete bans.bob;
  assert.equal(await denied(db,ip),false);
});

test('Cloudflare checks before serving, validates origin, ignores forged addresses',async t=>{
  const {access,denied}=await import('./access.mjs');
  const db=database();
  let ban=null;
  t.mock.method(globalThis,'fetch',async url=>url.includes('lookup')?new Response(null,{status:400}):Response.json(ban));
  const ip='192.0.2.3';
  await denied(db,ip,'alice');
  const go=(path,headers={})=>access({request:new Request('https://jaxxed.cc'+path,{
    method:path.startsWith('/api/')?'POST':'GET',headers:{'CF-Connecting-IP':ip,'X-Forwarded-For':'192.0.2.45',...headers}}),
    env:{ACCESS:db},next:()=>new Response('allowed')});
  assert.equal((await go('/')).status,200);
  ban=Date.now();
  assert.match(await (await go('/archive/')).text(),/You are banned/);
  assert.equal((await go('/api/access')).status,403);
  assert.equal((await go('/api/access',{Origin:'https://unknown.example'})).status,400);
  assert.equal((await go('/api/access',{Authorization:'Bearer bad'})).status,401);
  assert.equal((await go('/api/access?status=alice')).status,401);
  ban=null;
  assert.equal((await go('/api/access')).status,204);
  assert.equal((await go('/')).status,200);
});

test('home page blocks on live Firebase ban and reloads on removal', async () => {
  const vm = require('node:vm'), fs = require('node:fs');
  const events = {}, storage = new Map();
  let modal = false, reloads = 0, removed = false;
  const auth = {onAuthStateChanged(fn){fn({uid:'abc',email:'bob@example.org'})}};
  const app = {name:'inkriot',auth:()=>auth,database:()=>({
    ref:path=>({on:(_,fn)=>{events[path]=v=>fn({val:()=>v})},off(){}})
  })};
  const context = {
    firebase:{apps:[app], initializeApp(){},auth(){},database(){}},
    document:{
      currentScript:{hasAttribute:()=>true}, body:{appendChild(){}},
      createElement:()=>({dataset:{},style:{},querySelector:()=>({}),addEventListener(){},showModal(){modal=true}}),
      querySelectorAll:()=>[{remove(){removed=true}}]
    },
    location:{reload(){reloads++}}, setTimeout(){},clearTimeout(){},
    localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)},
    fetch:async()=>new Response(null,{status:503}), console
  };
  context.window = context;
  vm.runInNewContext(fs.readFileSync(require.resolve('../shared/account.js'),'utf8'),context);
  await new Promise(resolve=>setImmediate(resolve));
  events['bans/abc'](null);
  assert.equal(modal,false);
  events['bans/abc'](Date.now());
  assert.ok(modal && removed);
  assert.equal(storage.get('jxBanned'),'abc');
  events['bans/abc'](null);
  assert.equal(storage.get('jxBanned'),'');
  assert.equal(reloads,1);
});


test('sign-in links the verified UID and only the owner can check link status',async t=>{
  const {access}=await import('./access.mjs');
  const db=database();
  let ban=null, identity='player';
  t.mock.method(globalThis,'fetch',async url=>url.includes('lookup')
    ? Response.json({users:[{localId:identity}]}) : Response.json(ban));
  const check=async (path,uid)=>{
    const headers={'CF-Connecting-IP':'2001:db8::1',Origin:'https://jaxxedarchive.com'};
    if(uid)headers.Authorization='Bearer x.'+Buffer.from(JSON.stringify({
      iss:'https://securetoken.google.com/jaxxedarchive',sub:uid,aud:'jaxxedarchive',auth_time:1
    })).toString('base64url')+'.x';
    return access({request:new Request('https://jaxxedarchive.pages.dev/api/access'+path,{method:'POST',headers}),env:{ACCESS:db}});
  };
  assert.equal((await check('','fake')).status,401);
  assert.equal((await check('','player')).status,204);
  assert.equal((await check('?status=player','player')).status,401);
  identity='NuyMrQIZfeMc0x1mk3eY8CwZsHa2';
  assert.equal((await (await check('?status=player',identity)).json()).linked,true);
  ban=Date.now();
  assert.equal((await check('')).status,403);
  ban=null;
  assert.equal((await check('')).status,204);
});
