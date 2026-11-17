import { readSettings, updateSettings } from './settings.js';
import { createAccessVerifier } from './access.js';
import { createTraffic } from './traffic.js';
import { createMonitor } from './monitor.js';

const isoDay = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
};
const bad = field => { const error = new Error(`Invalid ${field}`); error.code = 'bad_request'; throw error; };
const orderFields = 'id,product,email,status,amount amountCents,currency,created_at createdAt,paid_at paidAt';
export function createAdmin({ db, env, clock, send, fail, body, knownIds, mailer, accessVerifier, fetchJwks, http, fetchSource, monitorSources }) {
  const configured = Boolean(env.CF_ACCESS_TEAM_DOMAIN && env.CF_ACCESS_AUD);
  const verify = accessVerifier || createAccessVerifier({ env, clock, fetchJwks });
  const traffic = createTraffic({ env, clock, http });
  const monitor = createMonitor({ db, env, clock, fetchSource, mailer, sources: monitorSources });
  const settingsShape = () => ({ ...readSettings(db), stripeConfigured: Boolean(env.STRIPE_SECRET_KEY), resendConfigured: Boolean(env.RESEND_API_KEY), gaConfigured: Boolean(env.GA4_PROPERTY_ID && env.GA4_CREDENTIALS_FILE), monitorAlertsTo: env.MONITOR_ALERT_EMAIL || null });
  const writeLog = (action, email) => console.info('admin write', action, email, new Date(clock()).toISOString());
  function sales(url) {
    const today = new Date(clock()).toISOString().slice(0,10);
    const defaultFrom = new Date(Date.parse(`${today}T00:00:00Z`) - 29*86400000).toISOString().slice(0,10);
    const from = url.searchParams.get('from') ?? defaultFrom, to = url.searchParams.get('to') ?? today;
    if (!isoDay(from) || !isoDay(to) || from > to || (Date.parse(to)-Date.parse(from))/86400000 >= 400) bad('range');
    const begin = `${from}T00:00:00.000Z`, end = new Date(Date.parse(`${to}T00:00:00Z`)+86400000).toISOString();
    const rows = db.prepare("SELECT product,status,amount,paid_at FROM orders WHERE paid_at>=? AND paid_at<? AND status IN ('paid','refunded')").all(begin,end);
    const totals = { paidOrders: rows.length, grossCents: rows.reduce((sum,row)=>sum+row.amount,0), refundedOrders: rows.filter(row=>row.status==='refunded').length, refundedCents: rows.filter(row=>row.status==='refunded').reduce((sum,row)=>sum+row.amount,0) };
    const byProduct = [...new Set(rows.map(row=>row.product))].sort().map(product => { const subset=rows.filter(row=>row.product===product); return { product, paidOrders: subset.length, grossCents: subset.reduce((sum,row)=>sum+row.amount,0) }; });
    const byDay = []; for (let time=Date.parse(`${from}T00:00:00Z`); time<=Date.parse(`${to}T00:00:00Z`); time+=86400000) { const date=new Date(time).toISOString().slice(0,10), subset=rows.filter(row=>row.paid_at.startsWith(date)); byDay.push({ date, paidOrders: subset.length, grossCents: subset.reduce((sum,row)=>sum+row.amount,0) }); }
    const last12 = new Date(clock()); last12.setUTCMonth(last12.getUTCMonth()-12);
    const allTime = { paidOrders: db.prepare("SELECT count(*) n FROM orders WHERE paid_at IS NOT NULL AND status IN ('paid','refunded')").get().n, paidOrdersLast12Months: db.prepare("SELECT count(*) n FROM orders WHERE paid_at>=? AND status IN ('paid','refunded')").get(last12.toISOString()).n };
    return { range: { from,to }, totals, byProduct, byDay, allTime };
  }
  function orders(url) {
    const status=url.searchParams.get('status'), product=url.searchParams.get('product'), q=url.searchParams.get('q'), cursor=url.searchParams.get('cursor');
    const limitRaw=url.searchParams.get('limit'); const limit=limitRaw===null?50:Number(limitRaw);
    if (status && !['pending','paid','refunded','failed','disputed'].includes(status)) bad('status');
    if (product && !knownIds.has(product)) bad('product');
    if (!Number.isInteger(limit) || limit<1 || limit>100) bad('limit');
    let position=null;
    if (cursor) { try { position=JSON.parse(Buffer.from(cursor,'base64url').toString()); if (!Array.isArray(position) || position.length!==2 || position.some(v=>typeof v!=='string')) bad('cursor'); } catch { bad('cursor'); } }
    const where=[], args=[];
    if (status) { where.push('status=?'); args.push(status); }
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
    let admin;
    try { admin=await verify(req.headers['cf-access-jwt-assertion']); } catch { admin=null; }
    if (!admin?.email) { fail(res,'unauthorized'); return true; }
    if (req.method==='GET' && path==='/api/admin/me') send(res,200,{ email:admin.email });
    else if (path==='/api/admin/settings' && req.method==='GET') send(res,200,settingsShape());
    else if (path==='/api/admin/settings' && req.method==='PUT') { const input=await body(req,65536); db.exec('BEGIN'); try { updateSettings(db,input,knownIds,clock()); db.exec('COMMIT'); } catch (error) { db.exec('ROLLBACK'); throw error; } writeLog('settings',admin.email); send(res,200,settingsShape()); }
    else if (path==='/api/admin/sales' && req.method==='GET') send(res,200,sales(url));
    else if (path==='/api/admin/orders' && req.method==='GET') send(res,200,orders(url));
    else if (req.method==='POST' && /^\/api\/admin\/orders\/[^/]+\/revoke$/.test(path)) {
      const id=decodeURIComponent(path.split('/')[4]); const current=db.prepare('SELECT status FROM orders WHERE id=?').get(id);
      if (!current) fail(res,'order_not_found'); else if (current.status!=='paid') { send(res,409,{ error:'bad_request',message:'Order is not paid' }); }
      else { db.prepare("UPDATE orders SET status='refunded' WHERE id=? AND status='paid'").run(id); writeLog('revoke',admin.email); send(res,200,{ order:db.prepare(`SELECT ${orderFields} FROM orders WHERE id=?`).get(id) }); }
    }
    else if (path==='/api/admin/traffic' && req.method==='GET') { const range=url.searchParams.get('range')??'28d'; if (!['7d','28d','90d'].includes(range)) bad('range'); try { send(res,200,await traffic(range)); } catch { fail(res,'upstream_error'); } }
    else if (path==='/api/admin/monitor' && req.method==='GET') send(res,200,monitor.state());
    else if (path==='/api/admin/monitor/check' && req.method==='POST') { try { const result=await monitor.check(); writeLog('monitor check',admin.email); send(res,200,result); } catch (error) { if (error.code==='busy') fail(res,'busy'); else throw error; } }
    else if (req.method==='GET' && /^\/api\/admin\/monitor\/events\/\d+$/.test(path)) { const event=monitor.event(Number(path.split('/').at(-1))); if (!event) fail(res,'not_found'); else send(res,200,event); }
    else if (req.method==='POST' && /^\/api\/admin\/monitor\/events\/\d+\/review$/.test(path)) { const input=await body(req,65536); if (typeof input.note!=='string' || input.note.length>1000) bad('note'); const id=Number(path.split('/')[5]); if (!monitor.review(id,input.note)) fail(res,'not_found'); else { writeLog('monitor review',admin.email); send(res,200,monitor.event(id)); } }
    else fail(res,'not_found');
    return true;
  }
  return { handle, close: monitor.close };
}
