const test = require('node:test');
const assert = require('node:assert/strict');
const {handler} = require('./service.cjs');
process.env.JX_IP_KEY = 'x'.repeat(32);
process.env.JX_FIREBASE_JSON = '{}';
process.env.JX_EDGE_KEY = 'server-secret';
const ip = '192.0.2.1', other = '192.0.2.2';
const db = { bans: {} };
const run = handler(() => ({
  verify: async token => {
    if (token === 'bad') throw Error();
    return {uid: token};
  },
  read: async path => path.split('/').reduce((v,k) => v?.[k], db),
  update: async changes => {
    for (const [path, v] of Object.entries(changes)) {
      const keys = path.split('/'), key = keys.pop();
      keys.reduce((obj,k) => obj[k] ||= {},db)[key] = v;
    }
  }
}));
async function check(uid, address = ip, headers = {}, query = {}) {
  const req = {method: 'POST', query, headers: {'x-vercel-forwarded-for':address,...headers}};
  if (uid) req.headers.authorization = 'Bearer ' + uid;
  const res = { setHeader(){}, status(n){this.n=n;return this}, end(){return this.n},json(v){return v} };
  return run(req,res);
}
test('account, guest, new account, shared IP and unban', async () => {
  assert.equal(await check('a'),204);
  assert.equal(await check('b'),204);
  assert.equal(JSON.stringify(db).includes(ip),false);
  db.bans.a = Date.now();
  assert.equal(await check(),403);
  assert.equal(await check('new'),403);
  assert.equal(await check(null,other),204);
  assert.equal(await check('a',other),403);
  assert.equal(await check(null,other),403);
  db.bans.b = Date.now();
  delete db.bans.a;
  assert.equal(await check(),403);
  assert.equal(await check(null,other),204);
  delete db.bans.b;
  assert.equal(await check(),204);
  assert.equal(await check('a'),204);
  assert.equal(await check('new'),204);
});
test('only verified accounts, owner status, trusted proxy and allowed origins', async () => {
  assert.equal(await check('bad'),401);
  assert.equal(await check('a',ip,{}, {status:'a'}),401);
  assert.equal(await check(null,ip,{origin:'https://other.example'}),400);
  assert.equal(await check(null,ip,{'x-jx-ip':other}),401);
  db.bans.b = Date.now();
  assert.equal(await check(null,ip,{'x-forwarded-for':other}),403);
  assert.equal(await check(null,other,{'x-jx-ip':ip,'x-jx-key':'server-secret'}),403);
  delete db.bans.b;
});
test('edge denies before serving content and recovers on unban', async t => {
  const {guard} = await import('./edge.mjs');
  const req = new Request('https://jaxxed.cc/archive/');
  const next = () => new Response('archive');
  let status = 403;
  t.mock.method(globalThis,'fetch',async (url, opts) => {
    assert.equal(opts.headers['X-JX-IP'],ip);
    return new Response(null,{status,headers:{'X-JX-Access':'1'}});
  });
  const go = () => guard(req,'server-secret',ip,next);
  const page = await go();
  assert.equal(page.status,403);
  assert.match(await page.text(),/You are banned/);
  status = 204;
  assert.equal(await (await go()).text(),'archive');
  status = 503;
  assert.equal((await go()).status,503);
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

test('unconfigured endpoint returns 503 without connecting to Firebase',async()=>{
  delete process.env.JX_IP_KEY;
  const endpoint = require('../api/access.js');
  const res = { setHeader(){}, status(n){this.n=n;return this}, end(){return this.n} };
  assert.equal(await endpoint({method:'POST',headers:{}},res),503);
});
