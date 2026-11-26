import { readSettings, updateSettings } from './settings.js';
import { createAccessVerifier } from './access.js';
import { createTraffic } from './traffic.js';
import { createGoogleAuth } from './google-auth.js';
import { createBing } from './bing.js';
import { createSearch } from './search.js';
import { createIndexNow } from './indexnow.js';
import { createInspect } from './inspect.js';
import { createAiCitations } from './ai-citations.js';
import { createCompetitors } from './competitors.js';
import { createIdeas } from './ideas.js';
import { createMonitor } from './monitor.js';
import { revokeOrderAccess } from './storage.js';

const isoDay = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
};
const bad = field => { const error = new Error(`Invalid ${field}`); error.code = 'bad_request'; throw error; };
const orderFields = `id,product,email,status,amount amountCents,currency,created_at createdAt,paid_at paidAt,
  access_revoked_at accessRevokedAt,revoke_reason revokeReason,refunded_cents refundedCents,
  refunded_at refundedAt,disputed_at disputedAt`;
const derivedStatuses = new Map([
  ['revoked', 'access_revoked_at IS NOT NULL'],
  ['refunded', 'refunded_at IS NOT NULL'],
  ['disputed', 'disputed_at IS NOT NULL'],
]);
export function createAdmin({ db, env, siteUrl, clock, send, fail, body, knownIds, mailer, accessVerifier, fetchJwks, http, fetchSource, monitorSources }) {
  const configured = Boolean(env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD);
  const verify = accessVerifier || createAccessVerifier({ env, clock, fetchJwks });
  const accessToken = createGoogleAuth({ env, clock, http });
  const traffic = createTraffic({ env, clock, http, accessToken });
  const bing = createBing({ db, env, clock, http });
  const search = createSearch({ env, clock, http, accessToken, bing });
  const inspect = createInspect({ db, siteUrl, property: env.GSC_SITE_URL, configured: search.gscConfigured, clock, http, accessToken });
  const indexNow = createIndexNow({ db, siteUrl, key: env.INDEXNOW_KEY, clock, http });
  const ideas = createIdeas({ db, clock });
  const monitor = createMonitor({ db, env, clock, fetchSource, mailer, sources: monitorSources });
  const competitors = createCompetitors({ db, clock, siteUrl, http: fetchSource ?? http });
  const aiCitations = createAiCitations({ db, env, siteUrl, clock, http });
  const settingsShape = () => ({ ...readSettings(db), stripeConfigured: Boolean(env.STRIPE_SECRET_KEY), resendConfigured: Boolean(env.RESEND_API_KEY), gaConfigured: Boolean(env.GA4_PROPERTY_ID && env.GA4_CREDENTIALS_FILE), gscConfigured: search.gscConfigured, bingConfigured: bing.configured, indexNowConfigured: indexNow.configured, monitorAlertsTo: env.MONITOR_ALERT_EMAIL || null });
  const writeLog = (action, email) => console.info('admin write', action, email, new Date(clock()).toISOString());
  function sales(url) {
    const today = new Date(clock()).toISOString().slice(0,10);
    const defaultFrom = new Date(Date.parse(`${today}T00:00:00Z`) - 29*86400000).toISOString().slice(0,10);
    const from = url.searchParams.get('from') ?? defaultFrom, to = url.searchParams.get('to') ?? today;
    if (!isoDay(from) || !isoDay(to) || from > to || (Date.parse(to)-Date.parse(from))/86400000 >= 400) bad('range');
    const begin = `${from}T00:00:00.000Z`, end = new Date(Date.parse(`${to}T00:00:00Z`)+86400000).toISOString();
    const rows = db.prepare('SELECT product,amount,paid_at FROM orders WHERE paid_at>=? AND paid_at<?').all(begin,end);
    const grossCents = rows.reduce((sum, row) => sum + row.amount, 0);
    const refunds = db.prepare(`SELECT count(*) AS refundedOrders, coalesce(sum(refunded_cents), 0) AS refundedCents
      FROM orders WHERE refunded_at>=? AND refunded_at<?`).get(begin,end);
    const totals = {
      paidOrders: rows.length, grossCents, ...refunds, netCents: grossCents - refunds.refundedCents,
      revokedOrders: db.prepare('SELECT count(*) n FROM orders WHERE access_revoked_at>=? AND access_revoked_at<?').get(begin,end).n,
      disputedOrders: db.prepare('SELECT count(*) n FROM orders WHERE disputed_at>=? AND disputed_at<?').get(begin,end).n,
    };
    const byProduct = [...new Set(rows.map(row=>row.product))].sort().map(product => { const subset=rows.filter(row=>row.product===product); return { product, paidOrders: subset.length, grossCents: subset.reduce((sum,row)=>sum+row.amount,0) }; });
    const byDay = []; for (let time=Date.parse(`${from}T00:00:00Z`); time<=Date.parse(`${to}T00:00:00Z`); time+=86400000) { const date=new Date(time).toISOString().slice(0,10), subset=rows.filter(row=>row.paid_at.startsWith(date)); byDay.push({ date, paidOrders: subset.length, grossCents: subset.reduce((sum,row)=>sum+row.amount,0) }); }
    const last12 = new Date(clock()); last12.setUTCMonth(last12.getUTCMonth()-12);
    const allTime = { paidOrders: db.prepare('SELECT count(*) n FROM orders WHERE paid_at IS NOT NULL').get().n, paidOrdersLast12Months: db.prepare('SELECT count(*) n FROM orders WHERE paid_at>=?').get(last12.toISOString()).n };
    return { range: { from,to }, totals, byProduct, byDay, allTime };
  }
  function orders(url) {
    const status=url.searchParams.get('status'), product=url.searchParams.get('product'), q=url.searchParams.get('q'), cursor=url.searchParams.get('cursor');
    const limitRaw=url.searchParams.get('limit'); const limit=limitRaw===null?50:Number(limitRaw);
    if (product && !knownIds.has(product)) bad('product');
    if (!Number.isInteger(limit) || limit<1 || limit>100) bad('limit');
    let position=null;
    if (cursor) { try { position=JSON.parse(Buffer.from(cursor,'base64url').toString()); if (!Array.isArray(position) || position.length!==2 || position.some(v=>typeof v!=='string')) bad('cursor'); } catch { bad('cursor'); } }
    const where=[], args=[];
    if (derivedStatuses.has(status)) where.push(derivedStatuses.get(status));
    else if (status) {
      if (!['pending','paid','failed'].includes(status)) bad('status');
      where.push('status=?'); args.push(status);
    }
    if (product) { where.push('product=?'); args.push(product); }
    if (q) { where.push(q.startsWith('ord_')?'id=?':'email_norm=?'); args.push(q.startsWith('ord_')?q:q.trim().toLowerCase()); }
    if (position) { where.push('(created_at<? OR (created_at=? AND id<?))'); args.push(position[0],position[0],position[1]); }
    const rows=db.prepare(`SELECT ${orderFields} FROM orders ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY created_at DESC,id DESC LIMIT ?`).all(...args,limit+1);
    const page=rows.slice(0,limit); const last=page.at(-1);
    return { orders:page, nextCursor: rows.length>limit ? Buffer.from(JSON.stringify([last.createdAt,last.id])).toString('base64url') : null };
  }
  async function handle(req,res,path,url) {
    if (!path.startsWith('/api/admin/')) return false;
    if (!configured) { fail(res,'not_found'); return true; }
    const startedAt = clock();
    let admin;
    try { admin=await verify(req.headers['cf-access-jwt-assertion']); } catch { admin=null; }
    if (!admin?.email) { fail(res,'unauthorized'); return true; }
    if (req.method==='GET' && path==='/api/admin/me') send(res,200,{ email:admin.email });
    else if (req.url.startsWith('/api/admin/ideas/') && req.method === 'PUT') {
      // URL.pathname normalizes even percent-encoded dot segments before routing.
      const key = req.url.split('?', 1)[0].slice('/api/admin/ideas/'.length);
      if (key.includes('/')) bad('key');
      const result = ideas.put(key, await body(req, 65536));
      writeLog(`idea ${result.decision.key} ${result.decision.status}`, admin.email);
      send(res, 200, result);
    }
    else if (path==='/api/admin/settings' && req.method==='GET') send(res,200,settingsShape());
    else if (path==='/api/admin/settings' && req.method==='PUT') { const input=await body(req,65536); db.exec('BEGIN'); try { updateSettings(db,input,knownIds,clock()); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; } writeLog('settings',admin.email); send(res,200,settingsShape()); }
    else if (path==='/api/admin/sales' && req.method==='GET') send(res,200,sales(url));
    else if (path==='/api/admin/orders' && req.method==='GET') send(res,200,orders(url));
    else if (req.method==='POST' && /^\/api\/admin\/orders\/[^/]+\/revoke$/.test(path)) {
      const id = decodeURIComponent(path.split('/')[4]);
      const revoked = revokeOrderAccess(db, id, new Date(clock()).toISOString());
      const order = db.prepare(`SELECT ${orderFields} FROM orders WHERE id=?`).get(id);
      if (!order) fail(res,'order_not_found');
      else if (!revoked) send(res,409,{ error:'bad_request', message:'A paid order with active access is required' });
      else { writeLog('revoke',admin.email); send(res,200,{ order }); }
    }
    else if (path==='/api/admin/traffic' && req.method==='GET') { const range=url.searchParams.get('range')??'28d'; if (!['7d','28d','90d'].includes(range)) bad('range'); try { send(res,200,await traffic(range)); } catch { fail(res,'upstream_error'); } }
    else if (path === '/api/admin/search' && req.method === 'GET') {
      const range = url.searchParams.get('range') ?? '28d';
      if (!['28d', '90d'].includes(range)) bad('range');
      send(res, 200, await search.report(range));
    }
    else if (path === '/api/admin/keywords' && req.method === 'POST') {
      const result = await bing.keywords(await body(req, 65536));
      writeLog('keywords', admin.email);
      send(res, 200, result);
    }
    else if (path === '/api/admin/inspect' && req.method === 'POST') {
      const result = await inspect(await body(req, 65536), startedAt);
      writeLog('inspect', admin.email);
      send(res, 200, result);
    }
    else if (path === '/api/admin/indexnow' && req.method === 'GET') send(res, 200, indexNow.state());
    else if (path === '/api/admin/indexnow/submit' && req.method === 'POST') {
      try {
        const result = await indexNow.submit();
        writeLog('indexnow submit', admin.email);
        send(res, 200, result);
      } catch (error) {
        if (error.code === 'busy') fail(res, 'busy', 'IndexNow submission is running');
        else throw error;
      }
    }
    else if (path === '/api/admin/competitors' && req.method === 'GET') send(res, 200, competitors.state());
    else if (path === '/api/admin/competitors/sources' && req.method === 'POST') {
      const url = competitors.add(await body(req, 65536));
      writeLog('competitors add ' + url, admin.email);
      send(res, 200, competitors.state());
    }
    else if (/^\/api\/admin\/competitors\/sources\/[^/]+$/.test(path) && req.method === 'DELETE') {
      const removed = competitors.remove(path.split('/').at(-1));
      if (!removed) fail(res, 'not_found');
      else {
        writeLog('competitors delete ' + removed, admin.email);
        send(res, 200, competitors.state());
      }
    }
    else if (path === '/api/admin/ai-citations' && req.method === 'GET') send(res, 200, aiCitations.state());
    else if (/^\/api\/admin\/ai-citations\/answers\/\d+$/.test(path) && req.method === 'GET') {
      const answer = aiCitations.answer(Number(path.split('/').at(-1)));
      if (!answer) fail(res, 'not_found');
      else send(res, 200, answer);
    }
    else if (path === '/api/admin/ai-citations/run' && req.method === 'POST') {
      const result = aiCitations.start();
      if (result.error) fail(res, result.error, result.error === 'busy' ? 'AI citation run is in progress' : undefined);
      else {
        writeLog('ai citations run', admin.email);
        send(res, 202, result);
      }
    }
    else if (path === '/api/admin/competitors/check' && req.method === 'POST') {
      try {
        const result = await competitors.check();
        writeLog('competitors check', admin.email);
        send(res, 200, result);
      } catch (error) {
        if (error.code === 'busy') fail(res, 'busy', 'Competitor check is running');
        else throw error;
      }
    }
    else if (path === '/api/admin/ideas' && req.method === 'GET') send(res, 200, ideas.state());
    else if (path==='/api/admin/monitor' && req.method==='GET') send(res,200,monitor.state());
    else if (path==='/api/admin/monitor/check' && req.method==='POST') { try { const result=await monitor.check(); writeLog('monitor check',admin.email); send(res,200,result); } catch (error) { if (error.code==='busy') fail(res,'busy'); else throw error; } }
    else if (req.method==='GET' && /^\/api\/admin\/monitor\/events\/\d+$/.test(path)) { const event=monitor.event(Number(path.split('/').at(-1))); if (!event) fail(res,'not_found'); else send(res,200,event); }
    else if (req.method==='POST' && /^\/api\/admin\/monitor\/events\/\d+\/review$/.test(path)) { const input=await body(req,65536); if (typeof input.note!=='string' || input.note.length>1000) bad('note'); const id=Number(path.split('/')[5]); if (!monitor.review(id,input.note)) fail(res,'not_found'); else { writeLog('monitor review',admin.email); send(res,200,monitor.event(id)); } }
    else fail(res,'not_found');
    return true;
  }
  return { handle, close() { monitor.close(); competitors.close(); aiCitations.close(); indexNow.close(); } };
}
