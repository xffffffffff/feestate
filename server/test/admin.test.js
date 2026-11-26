import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateKeyPairSync, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createApp } from '../src/app.js';
import { createAccessVerifier } from '../src/access.js';
import { openStore } from '../src/storage.js';
import { monitorSources } from '../src/monitor-sources.js';
import { seedSettings, readSettings, effectivePrice } from '../src/settings.js';
import { callApi } from './http.js';

const secret='0123456789abcdef0123456789abcdef';
async function fixture(t, extra={}) {
  const dir=mkdtempSync(join(tmpdir(),'fs-admin-')); let time=Date.parse('2026-11-17T12:00:00Z');
  const mails=[], intents=new Map(); let serial=0;
  const stripe={ paymentIntents:{ async create(input){ const id=`pi_${++serial}`; const pi={ ...input,id,client_secret:`${id}_secret_test`,status:'processing' }; intents.set(id,pi); return pi; }, async retrieve(id){ return intents.get(id); } }, webhooks:{ constructEvent(raw){ return JSON.parse(raw.toString()); } } };
  const env={ STRIPE_SECRET_KEY:'sk_test', RESEND_API_KEY:'re_test', MAIL_FROM:'FeeState <access@feestate.com>', LICENSE_SIGNING_SECRET:secret, PUBLIC_SITE_URL:'https://feestate.com', CF_ACCESS_TEAM_DOMAIN:'team.cloudflareaccess.com', CF_ACCESS_AUD:'aud_test', ...extra.env };
  const mailer=extra.mailer ?? { async send(message){ mails.push(message); } };
  const app=createApp({ env,stripe,mailer,dataDir:dir,clock:()=>time,accessVerifier:extra.accessVerifier || (async()=>({email:'owner@example.com'})),fetchSource:extra.fetchSource,monitorSources:extra.monitorSources,http:extra.http });
  t.after(async()=>{ await app.close(); rmSync(dir,{recursive:true,force:true}); });
  const call = (path, method, value, headers) => callApi(app.server, path, method, value, { 'Cf-Access-Jwt-Assertion': 'test', ...headers });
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
    assert.deepEqual(result.body.banner,{...banner(linkUrl,'L'.repeat(60)),endsAt:null});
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
test('banner endsAt normalizes legacy settings and validates UTC expiry', async t => {
  const f = await fixture(t), route = '/api/admin/settings';
  const banner = { enabled: true, text: 'Notice', tone: 'info', linkUrl: null, linkLabel: null };
  f.app.db.prepare("UPDATE settings SET value=? WHERE key='banner'").run(JSON.stringify(banner));
  const noEnd = { ...banner, endsAt: null };
  assert.deepEqual((await f.call(route)).body.banner, noEnd);
  assert.deepEqual((await f.call('/api/config')).body.site.banner, noEnd);
  assert.deepEqual((await f.call(route, 'PUT', { banner })).body.banner, noEnd);
  assert.deepEqual(JSON.parse(f.app.db.prepare("SELECT value FROM settings WHERE key='banner'").get().value), noEnd);
  assert.equal((await f.call(route, 'PUT', { banner: noEnd })).status, 200);
  for (const endsAt of ['2026-11-17T12:00:00Z', '2026-11-16T00:00:00Z', '2027-02-30T00:00:00Z', 'tomorrow', 123]) {
    const result = await f.call(route, 'PUT', { banner: { ...banner, endsAt } });
    assert.equal(result.status, 400);
    assert.match(result.body.message, /banner\.endsAt/);
  }
  assert.equal((await f.call(route, 'PUT', { banner: { ...banner, enabled: false, endsAt: '2026-11-16T00:00:00Z' } })).status, 200);
  assert.equal((await f.call(route, 'PUT', { banner: { ...banner, enabled: false, endsAt: 'invalid' } })).status, 400);
});
test('config expires the banner and bounds cache age at promo and banner transitions', async t => {
  const f = await fixture(t);
  const banner = { enabled: true, text: 'Notice', tone: 'info', linkUrl: null, linkLabel: null, endsAt: '2026-11-17T12:00:20.900Z' };
  const promo = { enabled: true, label: 'Offer', products: ['pack'], priceCents: 2000, startsAt: '2026-11-17T12:00:07Z', endsAt: '2026-11-17T12:00:40Z' };
  assert.equal((await f.call('/api/admin/settings', 'PUT', { banner, promo })).status, 200);
  async function check(maxAge, enabled, amount) {
    const config = await f.call('/api/config');
    assert.equal(config.headers.get('cache-control'), `public, max-age=${maxAge}`);
    assert.deepEqual(config.body.site.banner, { ...banner, enabled });
    assert.equal(config.body.products[0].amount, amount);
  }
  await check(7, true, 3900);
  f.advance(7000);
  await check(13, true, 2000);
  f.advance(13500);
  await check(1, true, 2000);
  f.advance(400);
  await check(19, false, 2000);
  f.advance(19100);
  await check(60, false, 3900);
  assert.deepEqual((await f.call('/api/admin/settings')).body.banner, banner);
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
test('sales counts payments, refunds, revocations and disputes by their own dates',async t=>{
  const f=await fixture(t); const db=f.app.db;
  const add=db.prepare("INSERT INTO orders (id,product,email,email_norm,amount,currency,status,created_at,paid_at) VALUES (?,'pack','buyer@example.com','buyer@example.com',3900,'usd',?,?,?)");
  add.run('ord_a','paid','2026-11-15T10:00:00.000Z','2026-11-15T10:00:00.000Z');
  add.run('ord_b','paid','2026-11-17T10:00:00.000Z','2026-11-17T10:00:00.000Z');
  add.run('ord_old','paid','2025-01-01T10:00:00.000Z','2025-01-01T10:00:00.000Z');
  db.exec(`UPDATE orders SET access_revoked_at='2026-11-15T00:00:00.000Z', revoke_reason='admin' WHERE id='ord_a';
    UPDATE orders SET refunded_at='2026-11-18T00:00:00.000Z', refunded_cents=900 WHERE id='ord_a';
    UPDATE orders SET access_revoked_at='2026-11-17T23:59:59.999Z', disputed_at='2026-11-17T23:59:59.999Z', revoke_reason='dispute' WHERE id='ord_b';
    UPDATE orders SET access_revoked_at=paid_at, revoke_reason='admin', refunded_at='2026-11-16T00:00:00.000Z', refunded_cents=1200 WHERE id='ord_old'`);
  const result=await f.call('/api/admin/sales?from=2026-11-15&to=2026-11-17');
  assert.deepEqual(result.body.byDay.map(row=>row.paidOrders),[1,0,1]);
  assert.deepEqual(result.body.byDay.map(row=>row.grossCents),[3900,0,3900]);
  assert.deepEqual(result.body.byProduct,[{product:'pack',paidOrders:2,grossCents:7800}]);
  assert.deepEqual(result.body.totals,{paidOrders:2,grossCents:7800,refundedOrders:1,refundedCents:1200,netCents:6600,revokedOrders:2,disputedOrders:1});
  const refundOnly = await f.call('/api/admin/sales?from=2026-11-18&to=2026-11-18');
  assert.deepEqual(refundOnly.body.totals,{paidOrders:0,grossCents:0,refundedOrders:1,refundedCents:900,netCents:-900,revokedOrders:0,disputedOrders:0});
  assert.deepEqual(result.body.allTime,{paidOrders:3,paidOrdersLast12Months:2});
  assert.equal((await f.call('/api/admin/sales?from=2025-01-01&to=2026-11-17')).status,400);
});
test('orders cursor, exact email, and revoke',async t=>{
  const f=await fixture(t); const db=f.app.db;
  const add=db.prepare("INSERT INTO orders (id,product,email,email_norm,amount,currency,status,created_at,paid_at) VALUES (?,'pack',?, ?,3900,'usd','paid',?,?)");
  for(let i=0;i<3;i++) add.run(`ord_${i}`,'Buyer@Example.com','buyer@example.com',`2026-11-${String(17-i).padStart(2,'0')}T10:00:00.000Z`,'2026-11-17T11:00:00.000Z');
  const one=await f.call('/api/admin/orders?limit=2&q=BUYER@example.com'); assert.equal(one.body.orders.length,2); assert.ok(one.body.nextCursor);
  const two=await f.call(`/api/admin/orders?limit=2&cursor=${encodeURIComponent(one.body.nextCursor)}`); assert.deepEqual(two.body.orders.map(o=>o.id),['ord_2']);
  const revoked=await f.call('/api/admin/orders/ord_0/revoke','POST'); assert.equal(revoked.body.order.status,'paid');
  assert.equal((await f.call('/api/admin/orders/ord_0/revoke','POST')).status,409);
  assert.equal((await f.call('/api/admin/orders/missing/revoke','POST')).body.error,'order_not_found');
});
test('orders expose independent payment, refund, dispute and access filters', async t => {
  const f = await fixture(t), route = '/api/admin/orders';
  const time = '2026-11-17T12:00:00.000Z';
  const insert = f.app.db.prepare(`INSERT INTO orders (id,product,email,email_norm,amount,currency,created_at,
    status,paid_at,access_revoked_at,revoke_reason,refunded_cents,refunded_at,disputed_at)
    VALUES (?,'pack','a@b.co','a@b.co',3900,'usd',?,?,?,?,?,?,?,?)`);
  insert.run('ord_admin', time, 'paid', time, time, 'admin', 0, null, null);
  insert.run('ord_both', time, 'paid', time, time, 'dispute', 700, time, time);
  insert.run('ord_pending', time, 'pending', null, time, 'refund', 400, time, null);
  insert.run('ord_failed', time, 'failed', null, null, null, 0, null, null);
  const expected = {
    pending: ['ord_pending'], paid: ['ord_both', 'ord_admin'], failed: ['ord_failed'],
    revoked: ['ord_pending', 'ord_both', 'ord_admin'], refunded: ['ord_pending', 'ord_both'], disputed: ['ord_both'],
  };
  for (const [status, ids] of Object.entries(expected)) {
    const result = await f.call(`${route}?status=${status}`);
    assert.equal(result.status, 200);
    assert.deepEqual(result.body.orders.map(order => order.id), ids);
  }
  const [order] = (await f.call(`${route}?status=disputed&q=ord_both`)).body.orders;
  assert.deepEqual(order, {
    id: 'ord_both', product: 'pack', email: 'a@b.co', amountCents: 3900, currency: 'usd', status: 'paid',
    createdAt: time, paidAt: time, accessRevokedAt: time, revokeReason: 'dispute', refundedCents: 700, refundedAt: time, disputedAt: time,
  });
  assert.equal((await f.call(`${route}?status=unknown`)).status, 400);
  assert.equal((await f.call(`${route}/ord_failed/revoke`, 'POST')).status, 409);
});
test('admin revoke denies entitlements and preserves the first reason after a later refund', async t => {
  const f = await fixture(t);
  const { orderId, paymentIntentId } = (await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' })).body;
  f.intents.get(paymentIntentId).status = 'succeeded';
  const complete = () => f.call('/api/checkout/complete', 'POST', { orderId, paymentIntentId });
  const auth = { Authorization: `Bearer ${(await complete()).body.token}` };
  assert.equal((await f.call('/api/entitlements', 'GET', undefined, auth)).status, 200);
  const { order } = (await f.call(`/api/admin/orders/${orderId}/revoke`, 'POST')).body;
  assert.equal(order.status, 'paid');
  assert.equal(order.revokeReason, 'admin');
  assert.equal(order.accessRevokedAt, '2026-11-17T12:00:00.000Z');
  assert.equal(order.refundedCents, 0);
  assert.equal(order.refundedAt, null);
  assert.equal(order.disputedAt, null);
  assert.equal((await f.call('/api/entitlements', 'GET', undefined, auth)).status, 403);
  assert.equal((await f.call('/api/token/refresh', 'POST', undefined, auth)).status, 403);
  assert.equal((await complete()).status, 403);
  const event = { id: 'evt_later', type: 'charge.refunded', created: Date.parse('2026-11-18T12:00:00Z') / 1000,
    data: { object: { payment_intent: paymentIntentId, amount_refunded: 800 } } };
  assert.equal((await f.call('/api/webhooks/stripe', 'POST', event)).status, 200);
  const [updated] = (await f.call('/api/admin/orders?status=refunded')).body.orders;
  assert.deepEqual(updated, { ...order, refundedAt: '2026-11-18T12:00:00.000Z', refundedCents: 800 });
});
test('CLI revokes active access once and lists the accounting fields', async t => {
  const f = await fixture(t);
  const { orderId, paymentIntentId } = (await f.call('/api/checkout/intent', 'POST', { product: 'pack', email: 'buyer@example.com' })).body;
  const cli = (...args) => spawnSync(process.execPath, ['src/cli.js', ...args], { cwd: new URL('../', import.meta.url), env: { ...process.env, DATA_DIR: f.dir }, encoding: 'utf8' });
  assert.equal(cli('revoke', orderId).status, 1);
  f.intents.get(paymentIntentId).status = 'succeeded';
  assert.equal((await f.call('/api/checkout/complete', 'POST', { orderId, paymentIntentId })).status, 200);
  assert.equal(cli('revoke', orderId).status, 0);
  assert.equal(cli('revoke', orderId).status, 1);
  const result = cli('list', ' BUYER@example.com ');
  assert.equal(result.status, 0);
  for (const field of ['access_revoked_at:', "status: 'paid'", "revoke_reason: 'admin'", 'refunded_at: null', 'refunded_cents: 0', 'disputed_at: null']) assert.ok(result.stdout.includes(field));
  assert.doesNotMatch(result.stdout, /buyer@example.com/);
});
test('traffic caches reports and includes checker_first_input and checkout_payable',async t=>{
  const plain=await fixture(t); assert.deepEqual((await plain.call('/api/admin/traffic')).body,{configured:false});
  const dir=mkdtempSync(join(tmpdir(),'fs-ga-')); t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const {privateKey}=generateKeyPairSync('rsa',{modulusLength:2048}); const file=join(dir,'ga.json'); writeFileSync(file,JSON.stringify({client_email:'bot@example.com',private_key:privateKey.export({format:'pem',type:'pkcs8'})}));
  const eventRows = ['checker_first_input','check_started','checkout_payable','unrelated'].map((value, index) => ({
    dimensionValues: [{ value }], metricValues: [{ value: String(index + 1) }],
  }));
  let calls=0; const http=async url=>{ const call=++calls; return {ok:true,async json(){ if(url.includes('oauth2')) return {access_token:'abc',expires_in:3600}; const n=call-2; return { rows: n===0 ? [{metricValues:[{value:'10'},{value:'4'},{value:'3'}]}] : n===1 ? [{dimensionValues:[{value:'20261117'}],metricValues:[{value:'10'},{value:'4'}]}] : n===2 ? [{dimensionValues:[{value:'/il/'}],metricValues:[{value:'10'}]}] : n===3 ? [{dimensionValues:[{value:'google'},{value:'organic'}],metricValues:[{value:'4'}]}] : eventRows }; } }; };
  const f=await fixture(t,{env:{GA4_PROPERTY_ID:'123',GA4_CREDENTIALS_FILE:file},http});
  const result=await f.call('/api/admin/traffic?range=7d'); assert.equal(result.body.configured,true); assert.equal(result.body.totals.pageViews,10);
  assert.deepEqual(result.body.events,[{name:'checker_first_input',count:1},{name:'check_started',count:2},{name:'checkout_payable',count:3}]);
  await f.call('/api/admin/traffic?range=7d'); assert.equal(calls,8); // +2 landing page reports (v1.3)
  assert.equal((await f.call('/api/admin/traffic?range=1d')).status,400);
});
test('traffic upstream failure uses 502 without leaking credentials',async t=>{
  const f=await fixture(t,{env:{GA4_PROPERTY_ID:'123',GA4_CREDENTIALS_FILE:'/missing/private.json'}});
  const result=await f.call('/api/admin/traffic'); assert.equal(result.status,502);
  assert.equal(result.body.error,'upstream_error'); assert.doesNotMatch(JSON.stringify(result.body),/private/);
});
test('monitor baseline, change, failures, review, and alert',async t=>{
  let content='First paragraph'; const source={id:'one',label:'Test law',url:'https://example.com/law',kind:'html'};
  const fetchSource=async()=> content===null ? {ok:false,status:503} : {ok:true,async arrayBuffer(){ return Buffer.from(`<html><nav>noise</nav><main><p>${content}</p></main></html>`); }};
  const f=await fixture(t,{env:{MONITOR_ALERT_EMAIL:'owner@example.com'},fetchSource,monitorSources:[source]});
  assert.equal((await f.call('/api/admin/monitor/check','POST')).body.events.length,0);
  content='Changed paragraph'; const changed=await f.call('/api/admin/monitor/check','POST'); assert.equal(changed.body.events.length,1); assert.equal(f.mails.length,1); assert.doesNotMatch(f.mails[0].text,/Changed paragraph/);
  const id=changed.body.events[0].id; const detail=await f.call(`/api/admin/monitor/events/${id}`); assert.match(detail.body.diff,/Changed paragraph/);
  assert.equal((await f.call(`/api/admin/monitor/events/${id}/review`,'POST',{note:'Checked'})).body.status,'reviewed');
  content=null; for(let i=0;i<3;i++) await f.call('/api/admin/monitor/check','POST');
  const failed=(await f.call('/api/admin/monitor')).body.sources[0];
  assert.equal(failed.failures,3); assert.equal(failed.lastError,'HTTP 503');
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
test('JSON monitor keeps its baseline on parse failure and diffs the next valid change by line', async t => {
  const source = { id: 'json', label: 'Board matters', url: 'https://example.com/matters', kind: 'json' };
  const held = [{ MatterFile: '24-5318', MatterStatusName: 'Held / Deferred in Committee' }];
  let body = JSON.stringify(held);
  const f = await fixture(t, {
    env: { MONITOR_ALERT_EMAIL: 'owner@example.com' },
    fetchSource: async () => new Response(body),
    monitorSources: [source],
  });
  const check = async () => (await f.call('/api/admin/monitor/check', 'POST')).body;
  const baseline = f.app.db.prepare('SELECT hash,content,size FROM monitor_sources WHERE id=?');

  const first = await check();
  assert.equal(first.sources[0].failures, 0);
  assert.equal(first.events.length, 0);
  assert.equal(f.mails.length, 0);
  const original = baseline.get(source.id);
  assert.equal(original.content, JSON.stringify(held, null, 2));

  body = '[{"MatterFile":';
  const failed = await check();
  assert.equal(failed.sources[0].failures, 1);
  assert.equal(failed.sources[0].lastError, 'Invalid response');
  assert.equal(failed.events.length, 0);
  assert.equal(f.mails.length, 0);
  assert.deepEqual(baseline.get(source.id), original);

  const approved = [{ ...held[0], MatterStatusName: 'Approved' }];
  body = JSON.stringify(approved);
  const changed = await check();
  assert.equal(changed.sources[0].failures, 0);
  assert.equal(changed.events.length, 1);
  assert.equal(f.mails.length, 1);
  const updated = baseline.get(source.id);
  assert.equal(updated.content, JSON.stringify(approved, null, 2));
  const { body: event } = await f.call(`/api/admin/monitor/events/${changed.events[0].id}`);
  assert.equal(event.oldHash, original.hash);
  assert.equal(event.newHash, updated.hash);
  assert.deepEqual(event.diff.split('\n').filter(line => /^[-+] /.test(line)), [
    '-    "MatterStatusName": "Held / Deferred in Committee"',
    '+    "MatterStatusName": "Approved"',
  ]);
});
test('JSON monitor ignores whitespace and key reordering that produces identical serialized text', async t => {
  let body = '{"2":"two","1":"one"}';
  const f = await fixture(t, {
    env: { MONITOR_ALERT_EMAIL: 'owner@example.com' },
    fetchSource: async () => new Response(body),
    monitorSources: [{ id: 'json', label: 'JSON', url: 'https://example.com/data', kind: 'json' }],
  });
  await f.call('/api/admin/monitor/check', 'POST');
  body = '{\n  "1": "one",\n  "2": "two"\n}';
  const result = await f.call('/api/admin/monitor/check', 'POST');
  assert.equal(result.body.sources[0].failures, 0);
  assert.equal(result.body.events.length, 0);
  assert.equal(f.mails.length, 0);
});
test('Chicago eLMS monitor compares complete, sorted projections and exposes only public source fields', async t => {
  const source = monitorSources.find(({ id }) => id === 'chicago-elms-5-12');
  const first = {
    recordNumber: 'O2026-001', type: 'Ordinance', title: 'Chapter 5-12 amendment', status: 'Introduced',
    subStatus: 'In committee', introductionDate: '2026-10-01', finalActionDate: '2026-11-01',
  };
  const second = { recordNumber: 'O2026-002', title: 'RLTO notice' };
  let payload = { data: [second, { ...first, lastPublicationDate: '2026-11-01' }], meta: { count: 2 } };
  const f = await fixture(t, {
    env: { MONITOR_ALERT_EMAIL: 'owner@example.com' },
    fetchSource: async () => Response.json(payload), monitorSources: [source],
  });
  const check = async () => (await f.call('/api/admin/monitor/check', 'POST')).body;
  const baseline = f.app.db.prepare('SELECT hash,content,size FROM monitor_sources WHERE id=?');
  assert.equal((await check()).events.length, 0);
  const original = baseline.get(source.id);
  assert.equal(original.content, JSON.stringify([first, {
    recordNumber: 'O2026-002', type: null, title: 'RLTO notice', status: null,
    subStatus: null, introductionDate: null, finalActionDate: null,
  }], null, 2));
  const { body: state } = await f.call('/api/admin/monitor');
  assert.deepEqual(state.sources, [{
    id: 'chicago-elms-5-12', label: 'Chicago City Council: Chapter 5-12 (RLTO) ordinances (eLMS)',
    url: 'https://api.chicityclerkelms.chicago.gov/matter?search=%225-12%22&top=100', kind: 'json',
    lastCheckedAt: '2026-11-17T12:00:00.000Z', lastChangedAt: null, lastError: null, failures: 0, openEvents: 0,
  }]);

  const invalid = [{ data: {} }, { data: [first], meta: { count: 2 } }];
  for (const [index, response] of invalid.entries()) {
    payload = response;
    const failed = await check();
    assert.equal(failed.sources[0].failures, index + 1);
    assert.equal(failed.sources[0].lastError, 'Invalid response');
    assert.equal(failed.events.length, 0);
    assert.deepEqual(baseline.get(source.id), original);
  }

  payload = { data: [{ ...first, lastPublicationDate: '2026-11-19', attachments: ['notice.pdf'] }, second], meta: { count: 2 } };
  const recovered = await check();
  assert.equal(recovered.sources[0].failures, 0);
  assert.equal(recovered.events.length, 0);
  assert.equal(baseline.get(source.id).hash, original.hash);
  assert.equal(f.mails.length, 0);

  payload.data[0].status = 'Passed';
  const changed = await check();
  assert.equal(changed.events.length, 1);
  const { body: event } = await f.call(`/api/admin/monitor/events/${changed.events[0].id}`);
  assert.equal(event.oldHash, original.hash);
  assert.deepEqual(event.diff.split('\n').filter(line => /^[-+] /.test(line)), [
    '-    "status": "Introduced",', '+    "status": "Passed",',
  ]);
  assert.equal(f.mails.length, 1);
  assert.equal((await check()).events.length, 1);
  assert.equal(f.mails.length, 1);
});
test('JSON monitor sorts a top-level array by string value even when the sort field is omitted from the projection', async t => {
  const source = { id: 'array', label: 'Records', url: 'https://example.com', kind: 'json', fields: ['title'], sortBy: 'id' };
  const f = await fixture(t, {
    monitorSources: [source], fetchSource: async () => Response.json([{ id: 2, title: 'Two' }, { id: 10, title: 'Ten' }]),
  });
  await f.call('/api/admin/monitor/check', 'POST');
  const row = f.app.db.prepare('SELECT content FROM monitor_sources WHERE id=?').get(source.id);
  assert.equal(row.content, JSON.stringify([{ title: 'Ten' }, { title: 'Two' }], null, 2));
});
test('monitor emails failure counts at 3 and every 7 more, restarting after a successful check', async t => {
  const source = { id: 'one', label: 'Test law', url: 'https://example.com/law', kind: 'html' };
  let status = 403;
  const f = await fixture(t, {
    env: { MONITOR_ALERT_EMAIL: 'owner@example.com', PUBLIC_SITE_URL: 'https://admin.example.com/' },
    monitorSources: [source], fetchSource: async () => new Response('Upstream details', { status }),
  });
  const check = async () => (await f.call('/api/admin/monitor/check', 'POST')).body;
  async function failChecks(total) {
    status = 403;
    for (let count = 1; count <= total; count++) {
      const sent = f.mails.length;
      const result = await check();
      assert.equal(result.sources[0].failures, count);
      assert.equal(result.events.length, 0);
      if ([3, 10, 17].includes(count)) {
        assert.equal(f.mails.length, sent + 1);
        const message = f.mails.at(-1);
        assert.equal(message.to, 'owner@example.com');
        assert.equal(message.subject, 'FeeState monitor: Test law is failing');
        assert.equal(message.text, `Test law\nConsecutive failures: ${count}\nhttps://admin.example.com/admin/#monitor`);
        assert.equal(message.html, `<p>Test law</p><p>Consecutive failures: ${count}</p><p><a href="https://admin.example.com/admin/#monitor">Review in admin</a></p>`);
      } else {
        assert.equal(f.mails.length, sent);
      }
    }
  }
  await failChecks(17);
  status = 200;
  assert.equal((await check()).sources[0].failures, 0);
  assert.equal(f.mails.length, 3);
  await failChecks(3);
});
test('monitor skips failure email when MONITOR_ALERT_EMAIL is unset', async t => {
  const source = { id: 'one', label: 'Test law', url: 'https://example.com/law', kind: 'html' };
  const f = await fixture(t, { monitorSources: [source], fetchSource: async () => new Response(null, { status: 403 }) });
  for (let i = 0; i < 10; i++) await f.call('/api/admin/monitor/check', 'POST');
  assert.equal((await f.call('/api/admin/monitor')).body.sources[0].failures, 10);
  assert.equal(f.mails.length, 0);
});
test('failure email delivery errors log only the status code and preserve the failure count', async t => {
  const log = t.mock.method(console, 'error', () => {});
  const source = { id: 'one', label: 'Test law', url: 'https://example.com/law', kind: 'html' };
  const f = await fixture(t, {
    env: { MONITOR_ALERT_EMAIL: 'owner@example.com' },
    mailer: { async send() { throw Object.assign(new Error('Private delivery details'), { status: 503 }); } },
    monitorSources: [source], fetchSource: async () => new Response(null, { status: 403 }),
  });
  for (let i = 0; i < 4; i++) await f.call('/api/admin/monitor/check', 'POST');
  assert.equal((await f.call('/api/admin/monitor')).body.sources[0].failures, 4);
  const fetchFailure = ['monitor fetch failed', source.id, 'HTTP 403'];
  assert.deepEqual(log.mock.calls.map(call => call.arguments), [
    fetchFailure, fetchFailure, fetchFailure, ['monitor alert failed', 503], fetchFailure,
  ]);
});
test('legacy refunded orders migrate once from schema versions one and two', t => {
  const created = '2026-11-01T00:00:00.000Z', paid = '2026-11-02T00:00:00.000Z';
  for (const version of [1, 2]) {
    const dir = mkdtempSync(join(tmpdir(), 'fs-migrate-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const old = openStore(dir);
    old.exec(`DROP TABLE orders;
      CREATE TABLE orders (id TEXT PRIMARY KEY, product TEXT NOT NULL, email TEXT NOT NULL, email_norm TEXT NOT NULL,
        amount INTEGER NOT NULL, currency TEXT NOT NULL, payment_intent_id TEXT UNIQUE,
        status TEXT NOT NULL CHECK(status IN ('pending','paid','refunded','failed')), created_at TEXT NOT NULL, paid_at TEXT);
      CREATE INDEX orders_email_norm_idx ON orders(email_norm);
      PRAGMA user_version=${version};`);
    if (version === 1) old.exec('DROP TABLE settings; DROP TABLE monitor_events; DROP TABLE monitor_sources;');
    else old.exec('CREATE INDEX orders_created_idx ON orders(created_at DESC,id DESC); CREATE INDEX orders_paid_idx ON orders(paid_at);');
    const insert = old.prepare("INSERT INTO orders VALUES (?, 'pack', 'a@b.co', 'a@b.co', 3900, 'usd', NULL, ?, ?, ?)");
    insert.run('ord_paid', 'refunded', created, paid);
    insert.run('ord_failed', 'refunded', created, null);
    insert.run('ord_active', 'paid', created, paid);
    old.close();
    for (let open = 0; open < 2; open++) {
      const db = openStore(dir);
      assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
      for (const name of ['settings', 'monitor_sources', 'monitor_events']) assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name));
      const rows = db.prepare(`SELECT id, status, paid_at, access_revoked_at, revoke_reason,
        refunded_cents, refunded_at, disputed_at FROM orders ORDER BY id`).all().map(row => Object.values(row));
      assert.deepEqual(rows, [
        ['ord_active', 'paid', paid, null, null, 0, null, null],
        ['ord_failed', 'failed', null, created, 'legacy', 0, null, null],
        ['ord_paid', 'paid', paid, paid, 'legacy', 0, null, null],
      ]);
      db.close();
    }
  }
});
