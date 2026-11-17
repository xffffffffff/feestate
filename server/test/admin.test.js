import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createAccessVerifier } from '../src/access.js';
import { openStore } from '../src/storage.js';
import { seedSettings, readSettings, effectivePrice } from '../src/settings.js';

const secret='0123456789abcdef0123456789abcdef';
async function fixture(t, extra={}) {
  const dir=mkdtempSync(join(tmpdir(),'fs-admin-')); let time=Date.parse('2026-11-17T12:00:00Z');
  const mails=[], intents=new Map(); let serial=0;
  const stripe={ paymentIntents:{ async create(input){ const id=`pi_${++serial}`; const pi={ ...input,id,client_secret:`${id}_secret_test`,status:'processing' }; intents.set(id,pi); return pi; }, async retrieve(id){ return intents.get(id); } }, webhooks:{ constructEvent(raw){ return JSON.parse(raw.toString()); } } };
  const env={ STRIPE_SECRET_KEY:'sk_test', RESEND_API_KEY:'re_test', MAIL_FROM:'FeeState <access@feestate.com>', LICENSE_SIGNING_SECRET:secret, PUBLIC_SITE_URL:'https://feestate.com', CF_ACCESS_TEAM_DOMAIN:'team.cloudflareaccess.com', CF_ACCESS_AUD:'aud_test', ...extra.env };
  const mailer={ async send(message){ mails.push(message); } };
  const app=createApp({ env,stripe,mailer,dataDir:dir,clock:()=>time,accessVerifier:extra.accessVerifier || (async()=>({email:'owner@example.com'})),fetchSource:extra.fetchSource,monitorSources:extra.monitorSources,http:extra.http });
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{ await app.close(); rmSync(dir,{recursive:true,force:true}); });
  const base=`http://127.0.0.1:${app.server.address().port}`;
  async function call(path,method='GET',value,headers={}){ const response=await fetch(base+path,{method,headers:{ 'Cf-Access-Jwt-Assertion':'test',...(value===undefined?{}:{'Content-Type':'application/json'}),...headers },body:value===undefined?undefined:JSON.stringify(value)}); return { status:response.status,headers:response.headers,body:await response.json() }; }
  return { app,call,intents,mails,dir,advance:ms=>{time+=ms;} };
}

test('Access verifies signature, claims, expiry, allowlist and throttles unknown kid refresh', async()=>{
  const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),kid:'one',alg:'RS256'};
  let time=Date.parse('2026-11-17T12:00:00Z'), calls=0;
  const verify=createAccessVerifier({env:{CF_ACCESS_TEAM_DOMAIN:'team.cloudflareaccess.com',CF_ACCESS_AUD:'aud',ADMIN_EMAILS:'owner@example.com'},clock:()=>time,fetchJwks:async()=>{calls++;return {keys:[jwk]};}});
  function token(changes={},key=privateKey,kid='one'){ const head=Buffer.from(JSON.stringify({alg:'RS256',kid})).toString('base64url'); const payload=Buffer.from(JSON.stringify({iss:'https://team.cloudflareaccess.com',aud:['aud'],exp:time/1000+300,nbf:time/1000-1,email:'owner@example.com',...changes})).toString('base64url'); const data=`${head}.${payload}`; return `${data}.${sign('RSA-SHA256',Buffer.from(data),key).toString('base64url')}`; }
  assert.deepEqual(await verify(token()),{email:'owner@example.com'});
  assert.equal(await verify(token({exp:time/1000-61})),null);
  assert.equal(await verify(token({aud:['wrong']})),null);
  assert.equal(await verify(token({email:'other@example.com'})),null);
  assert.equal(await verify(token({},generateKeyPairSync('rsa',{modulusLength:2048}).privateKey)),null);
  assert.equal(await verify(token({},privateKey,'missing')),null);
  assert.equal(calls,1);
  time+=60000; assert.equal(await verify(token({},privateKey,'missing')),null); assert.equal(calls,2);
});
test('admin missing config returns 404 and invalid token returns 401',async t=>{
  const missing=await fixture(t,{env:{CF_ACCESS_AUD:''}});
  assert.equal((await missing.call('/api/admin/me')).status,404);
  const invalid=await fixture(t,{accessVerifier:async()=>null});
  assert.equal((await invalid.call('/api/admin/me')).body.error,'unauthorized');
});
test('settings validation, persistence, config and paused sales',async t=>{
  const f=await fixture(t); const initial=(await f.call('/api/admin/settings')).body;
  assert.equal(initial.portfolioVisible,false); assert.equal(initial.stripeConfigured,true);
  assert.equal((await f.call('/api/admin/settings','PUT',{banner:{enabled:true,text:'x'.repeat(281),tone:'info',linkUrl:null,linkLabel:null}})).status,400);
  assert.match((await f.call('/api/admin/settings','PUT',{links:{waitlist:'http://bad',alerts:null,feedback:null}})).body.message,/links/);
  const updated=await f.call('/api/admin/settings','PUT',{salesEnabled:false,restoreEnabled:false,productsOnSale:['portfolio'],portfolioVisible:true});
  assert.equal(updated.status,200); assert.equal(updated.body.salesEnabled,false);
  const config=await f.call('/api/config'); assert.equal(config.headers.get('cache-control'),'public, max-age=60');
  assert.deepEqual(config.body.products.map(p=>p.id),['portfolio']); assert.equal(config.body.site.portfolioVisible,true);
  assert.equal(config.body.paymentsEnabled,false); assert.equal(config.body.restoreEnabled,false);
  assert.equal((await f.call('/api/checkout/intent','POST',{product:'portfolio',email:'buyer@example.com'})).body.error,'sales_paused');
  assert.equal(f.app.db.prepare('SELECT count(*) n FROM orders').get().n,0); assert.equal(f.intents.size,0);
  assert.equal((await f.call('/api/restore/request','POST',{email:'buyer@example.com'})).body.error,'restore_disabled');
});
test('prices and promo seed on first start and fill missing rows in an older settings database',()=>{
  const dir=mkdtempSync(join(tmpdir(),'fs-prices-'));
  try {
    const db=openStore(dir), ids=new Set(['pack','portfolio']);
    seedSettings(db,{PRICE_PACK_CENTS:'4200',PRICE_PORTFOLIO_CENTS:'10500'},ids);
    assert.deepEqual(readSettings(db).prices,{pack:4200,portfolio:10500});
    assert.deepEqual(readSettings(db).promo,{enabled:false,label:'',priceCents:null,products:[],startsAt:null,endsAt:null});
    db.prepare("UPDATE settings SET value=? WHERE key='prices'").run(JSON.stringify({pack:5000,portfolio:12000}));
    seedSettings(db,{PRICE_PACK_CENTS:'1',PRICE_PORTFOLIO_CENTS:'1'},ids);
    assert.deepEqual(readSettings(db).prices,{pack:5000,portfolio:12000});
    db.prepare("DELETE FROM settings WHERE key IN ('prices','promo')").run();
    seedSettings(db,{PRICE_PACK_CENTS:'4300',PRICE_PORTFOLIO_CENTS:'11000'},ids);
    assert.deepEqual(readSettings(db).prices,{pack:4300,portfolio:11000});
    assert.equal(readSettings(db).promo.enabled,false);
    assert.deepEqual(readSettings(db).productsOnSale,['pack']);
    db.close();
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
test('price and promotion writes reject invalid fields without changing settings',async t=>{
  const f=await fixture(t), route='/api/admin/settings';
  async function reject(input,field){ const result=await f.call(route,'PUT',input); assert.equal(result.status,400); assert.equal(result.body.error,'bad_request'); assert.match(result.body.message,new RegExp(field.replace('.','\\.'))); }
  for(const amount of [49,100001,3900.5,'3900']) await reject({prices:{pack:amount,portfolio:9900}},'prices.pack');
  assert.equal((await f.call(route,'PUT',{prices:{pack:50,portfolio:100000}})).status,200);
  const base={enabled:true,label:'Offer',priceCents:50,products:['pack'],startsAt:null,endsAt:'2026-11-18T12:00:00Z'};
  await reject({promo:{...base,endsAt:null}},'promo.endsAt');
  await reject({promo:{...base,startsAt:'2026-11-19T12:00:00Z'}},'promo.endsAt');
  await reject({promo:{...base,endsAt:'2026-11-17T12:00:00Z'}},'promo.endsAt');
  await reject({promo:{...base,priceCents:50}},'promo.priceCents');
  await reject({promo:{...base,priceCents:49}},'promo.priceCents');
  await reject({promo:{...base,products:['unknown']}},'promo.products');
  assert.equal((await f.call(route)).body.promo.enabled,false);
  assert.deepEqual((await f.call(route)).body.prices,{pack:50,portfolio:100000});
});
test('effective price starts inclusively and ends exclusively for each product',()=>{
  const settings={prices:{pack:3900,portfolio:9900},promo:{enabled:true,label:'Launch',priceCents:1990,products:['pack'],startsAt:'2026-11-17T12:00:00Z',endsAt:'2026-11-18T12:00:00Z'}};
  const start=Date.parse(settings.promo.startsAt), end=Date.parse(settings.promo.endsAt);
  assert.deepEqual(effectivePrice(settings,'pack',start-1),{amount:3900,regularAmount:3900,promo:null});
  assert.deepEqual(effectivePrice(settings,'pack',start),{amount:1990,regularAmount:3900,promo:{label:'Launch',endsAt:settings.promo.endsAt}});
  assert.equal(effectivePrice(settings,'pack',end-1).amount,1990);
  assert.deepEqual(effectivePrice(settings,'pack',end),{amount:3900,regularAmount:3900,promo:null});
  assert.equal(effectivePrice(settings,'portfolio',start).promo,null);
  assert.equal(effectivePrice({...settings,prices:{pack:1500,portfolio:9900}},'pack',start).amount,1500);
});
test('config and intent use the active price; later completion and webhook retain the order amount',async t=>{
  const f=await fixture(t), route='/api/admin/settings';
  assert.equal((await f.call(route,'PUT',{prices:{pack:4000,portfolio:10000},productsOnSale:['pack','portfolio']})).status,200);
  const promo={enabled:true,label:'Launch',priceCents:2000,products:['pack'],startsAt:null,endsAt:'2026-11-17T12:00:01Z'};
  assert.equal((await f.call(route,'PUT',{promo})).status,200);
  const config=await f.call('/api/config');
  assert.deepEqual(config.body.products.map(({id,amount,regularAmount,promo})=>({id,amount,regularAmount,promo})),[
    {id:'pack',amount:2000,regularAmount:4000,promo:{label:'Launch',endsAt:promo.endsAt}},
    {id:'portfolio',amount:10000,regularAmount:10000,promo:null},
  ]);
  const first=await f.call('/api/checkout/intent','POST',{product:'pack',email:'buyer@example.com'});
  assert.equal(first.body.amount,2000);
  const firstId=first.body.clientSecret.split('_secret_')[0];
  assert.equal(f.intents.get(firstId).amount,2000);
  assert.equal(f.app.db.prepare('SELECT amount FROM orders WHERE id=?').get(first.body.orderId).amount,2000);
  const webhookOrder=await f.call('/api/checkout/intent','POST',{product:'pack',email:'buyer@example.com'});
  const webhookId=webhookOrder.body.clientSecret.split('_secret_')[0];
  f.advance(1000);
  assert.deepEqual((await f.call('/api/config')).body.products[0].promo,null);
  assert.equal((await f.call('/api/config')).body.products[0].amount,4000);
  assert.equal((await f.call(route,'PUT',{portfolioVisible:true})).status,200);
  const second=await f.call('/api/checkout/intent','POST',{product:'pack',email:'buyer@example.com'});
  assert.equal(second.body.amount,4000);
  f.intents.get(firstId).status='succeeded';
  assert.equal((await f.call('/api/checkout/complete','POST',{orderId:first.body.orderId,paymentIntentId:firstId})).status,200);
  const event={id:'evt_price_after_promo',type:'payment_intent.succeeded',data:{object:{...f.intents.get(webhookId),status:'succeeded'}}};
  assert.equal((await f.call('/api/webhooks/stripe','POST',event)).status,200);
  assert.equal(f.app.db.prepare('SELECT status FROM orders WHERE id=?').get(webhookOrder.body.orderId).status,'paid');
  assert.deepEqual(f.app.db.prepare('SELECT amount FROM orders ORDER BY amount').all().map(row=>row.amount),[2000,2000,4000]);
});
test('banner link URL and label validation',async t=>{
  const f=await fixture(t);
  const banner=(linkUrl,linkLabel=null)=>({enabled:true,text:'Notice',tone:'info',linkUrl,linkLabel});
  for(const linkUrl of [null,'https://example.com/path','/','/local/path?from=banner','/'.concat('a'.repeat(499))]) {
    const result=await f.call('/api/admin/settings','PUT',{banner:banner(linkUrl,'L'.repeat(60))});
    assert.equal(result.status,200,`Expected valid banner link: ${linkUrl}`);
    assert.deepEqual(result.body.banner,banner(linkUrl,'L'.repeat(60)));
  }
  assert.equal((await f.call('/api/admin/settings','PUT',{banner:banner(null,null)})).status,200);
  for(const linkUrl of ['javascript:alert(1)','data:text/plain,hello','http://example.com','//evil.com','/path with space','/path\nnext','https://example.com/path with space','https://user:pass@example.com','/'.concat('a'.repeat(500))]) {
    const result=await f.call('/api/admin/settings','PUT',{banner:banner(linkUrl)});
    assert.equal(result.status,400,`Expected invalid banner link: ${linkUrl}`);
    assert.equal(result.body.error,'bad_request');
  }
  const longLabel=await f.call('/api/admin/settings','PUT',{banner:banner('/local','L'.repeat(61))});
  assert.equal(longLabel.status,400);
  assert.equal(longLabel.body.error,'bad_request');
});
test('paused sales leave completion, refresh, restore, and entitlements working',async t=>{
  const f=await fixture(t);
  const intent=await f.call('/api/checkout/intent','POST',{product:'pack',email:'buyer@example.com'});
  const id=intent.body.clientSecret.split('_secret_')[0]; f.intents.get(id).status='succeeded';
  await f.call('/api/admin/settings','PUT',{salesEnabled:false});
  const complete=await f.call('/api/checkout/complete','POST',{orderId:intent.body.orderId,paymentIntentId:id});
  assert.equal(complete.status,200);
  assert.equal((await f.call('/api/entitlements','GET',undefined,{Authorization:`Bearer ${complete.body.token}`})).status,200);
  assert.equal((await f.call('/api/token/refresh','POST',undefined,{Authorization:`Bearer ${complete.body.token}`})).status,200);
  assert.equal((await f.call('/api/restore/request','POST',{email:'buyer@example.com'})).status,200);
  const token=f.mails[0].text.match(/#restore=([A-Za-z0-9_-]+)/)[1];
  assert.equal((await f.call('/api/restore/confirm','POST',{token})).status,200);
});
test('sales includes zero days, refunds, and last twelve month count',async t=>{
  const f=await fixture(t); const db=f.app.db;
  const add=db.prepare("INSERT INTO orders (id,product,email,email_norm,amount,currency,status,created_at,paid_at) VALUES (?,'pack','buyer@example.com','buyer@example.com',3900,'usd',?,?,?)");
  add.run('ord_a','paid','2026-11-15T10:00:00.000Z','2026-11-15T10:00:00.000Z');
  add.run('ord_b','refunded','2026-11-17T10:00:00.000Z','2026-11-17T10:00:00.000Z');
  add.run('ord_old','paid','2025-01-01T10:00:00.000Z','2025-01-01T10:00:00.000Z');
  const result=await f.call('/api/admin/sales?from=2026-11-15&to=2026-11-17');
  assert.deepEqual(result.body.byDay.map(row=>row.paidOrders),[1,0,1]);
  assert.deepEqual(result.body.totals,{paidOrders:2,grossCents:7800,refundedOrders:1,refundedCents:3900});
  assert.deepEqual(result.body.allTime,{paidOrders:3,paidOrdersLast12Months:2});
  assert.equal((await f.call('/api/admin/sales?from=2025-01-01&to=2026-11-17')).status,400);
});
test('orders cursor, exact email, and revoke',async t=>{
  const f=await fixture(t); const db=f.app.db;
  const add=db.prepare("INSERT INTO orders (id,product,email,email_norm,amount,currency,status,created_at,paid_at) VALUES (?,'pack',?, ?,3900,'usd','paid',?,?)");
  for(let i=0;i<3;i++) add.run(`ord_${i}`,'Buyer@Example.com','buyer@example.com',`2026-11-${String(17-i).padStart(2,'0')}T10:00:00.000Z`,'2026-11-17T11:00:00.000Z');
  const one=await f.call('/api/admin/orders?limit=2&q=BUYER@example.com'); assert.equal(one.body.orders.length,2); assert.ok(one.body.nextCursor);
  const two=await f.call(`/api/admin/orders?limit=2&cursor=${encodeURIComponent(one.body.nextCursor)}`); assert.deepEqual(two.body.orders.map(o=>o.id),['ord_2']);
  const revoked=await f.call('/api/admin/orders/ord_0/revoke','POST'); assert.equal(revoked.body.order.status,'refunded');
  assert.equal((await f.call('/api/admin/orders/ord_0/revoke','POST')).status,409);
  assert.equal((await f.call('/api/admin/orders/missing/revoke','POST')).body.error,'order_not_found');
});
test('traffic unconfigured and configured with cached reports',async t=>{
  const plain=await fixture(t); assert.deepEqual((await plain.call('/api/admin/traffic')).body,{configured:false});
  const dir=mkdtempSync(join(tmpdir(),'fs-ga-')); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048}); const file=join(dir,'ga.json'); writeFileSync(file,JSON.stringify({client_email:'bot@example.com',private_key:privateKey.export({format:'pem',type:'pkcs8'})}));
  let calls=0; const http=async url=>{ const call=++calls; return {ok:true,async json(){ if(url.includes('oauth2')) return {access_token:'abc',expires_in:3600}; const n=call-2; return { rows: n===0 ? [{metricValues:[{value:'10'},{value:'4'},{value:'3'}]}] : n===1 ? [{dimensionValues:[{value:'20261117'}],metricValues:[{value:'10'},{value:'4'}]}] : n===2 ? [{dimensionValues:[{value:'/il/'}],metricValues:[{value:'10'}]}] : n===3 ? [{dimensionValues:[{value:'google'},{value:'organic'}],metricValues:[{value:'4'}]}] : [{dimensionValues:[{value:'check_started'}],metricValues:[{value:'2'}]},{dimensionValues:[{value:'unrelated'}],metricValues:[{value:'9'}]}] }; } }; };
  const f=await fixture(t,{env:{GA4_PROPERTY_ID:'123',GA4_CREDENTIALS_FILE:file},http});
  const result=await f.call('/api/admin/traffic?range=7d'); assert.equal(result.body.configured,true); assert.equal(result.body.totals.pageViews,10); assert.deepEqual(result.body.events,[{name:'check_started',count:2}]);
  await f.call('/api/admin/traffic?range=7d'); assert.equal(calls,6);
  assert.equal((await f.call('/api/admin/traffic?range=1d')).status,400);
});
test('traffic upstream failure uses 502 without leaking credentials',async t=>{
  const f=await fixture(t,{env:{GA4_PROPERTY_ID:'123',GA4_CREDENTIALS_FILE:'/missing/private.json'}});
  const result=await f.call('/api/admin/traffic'); assert.equal(result.status,502);
  assert.equal(result.body.error,'upstream_error'); assert.doesNotMatch(JSON.stringify(result.body),/private/);
});
test('monitor baseline, change, failures, review, and alert',async t=>{
  let content='First paragraph'; const source={id:'one',label:'Test law',url:'https://example.com/law',kind:'html'};
  const fetchSource=async()=> content===null ? {ok:false} : {ok:true,async arrayBuffer(){ return Buffer.from(`<html><nav>noise</nav><main><p>${content}</p></main></html>`); }};
  const f=await fixture(t,{env:{MONITOR_ALERT_EMAIL:'owner@example.com'},fetchSource,monitorSources:[source]});
  assert.equal((await f.call('/api/admin/monitor/check','POST')).body.events.length,0);
  content='Changed paragraph'; const changed=await f.call('/api/admin/monitor/check','POST'); assert.equal(changed.body.events.length,1); assert.equal(f.mails.length,1); assert.doesNotMatch(f.mails[0].text,/Changed paragraph/);
  const id=changed.body.events[0].id; const detail=await f.call(`/api/admin/monitor/events/${id}`); assert.match(detail.body.diff,/Changed paragraph/);
  assert.equal((await f.call(`/api/admin/monitor/events/${id}/review`,'POST',{note:'Checked'})).body.status,'reviewed');
  content=null; for(let i=0;i<3;i++) await f.call('/api/admin/monitor/check','POST');
  assert.equal((await f.call('/api/admin/monitor')).body.sources[0].failures,3);
});
test('monitor rejects concurrent checks as busy',async t=>{
  let release; const hold=new Promise(resolve=>release=resolve);
  const f=await fixture(t,{fetchSource:async()=>{await hold; return {ok:true,async arrayBuffer(){return Buffer.from('<main>x</main>');}};},monitorSources:[{id:'one',label:'One',url:'https://example.com',kind:'html'}]});
  const first=f.call('/api/admin/monitor/check','POST'); await new Promise(resolve=>setTimeout(resolve,20));
  assert.equal((await f.call('/api/admin/monitor/check','POST')).body.error,'busy'); release(); assert.equal((await first).status,200);
});
test('PDF monitor compares byte hashes and reports sizes',async t=>{
  let bytes=Buffer.from('%PDF-first'); const source={id:'pdf',label:'County PDF',url:'https://example.com/law.pdf',kind:'pdf'};
  const f=await fixture(t,{monitorSources:[source],fetchSource:async()=>({ok:true,async arrayBuffer(){return bytes;}})});
  await f.call('/api/admin/monitor/check','POST'); bytes=Buffer.from('%PDF-second');
  const result=await f.call('/api/admin/monitor/check','POST');
  const event=await f.call(`/api/admin/monitor/events/${result.body.events[0].id}`);
  assert.match(event.body.diff,/PDF size:/); assert.equal(event.body.oldHash.length,64); assert.equal(event.body.newHash.length,64);
});
test('existing version one database migrates to settings and monitor schema',()=>{
  const dir=mkdtempSync(join(tmpdir(),'fs-migrate-')); const db=openStore(dir); db.exec('DROP TABLE settings; DROP TABLE monitor_events; DROP TABLE monitor_sources; DROP INDEX orders_created_idx; DROP INDEX orders_paid_idx; PRAGMA user_version=1;'); db.close();
  const upgraded=openStore(dir); assert.equal(upgraded.prepare('PRAGMA user_version').get().user_version,2); assert.ok(upgraded.prepare("SELECT name FROM sqlite_master WHERE name='settings'").get()); upgraded.close(); rmSync(dir,{recursive:true,force:true});
});
