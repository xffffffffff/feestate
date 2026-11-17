const keys = ['salesEnabled', 'restoreEnabled', 'productsOnSale', 'portfolioVisible', 'banner', 'links'];
const has = (obj, key) => Object.hasOwn(obj, key);
const url = value => value === null || (typeof value === 'string' && value.length <= 500 && /^https:\/\/[^\s]+$/i.test(value) && (() => { try { const parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password; } catch { return false; } })());
const bannerUrl = value => value === null || (typeof value === 'string' && (url(value) || (value.length <= 500 && /^\/(?!\/)[^\s]*$/.test(value))));
function invalid(field) { const error = new Error(`Invalid ${field}`); error.code = 'bad_request'; throw error; }
export function seedSettings(db, env, knownIds) {
  const firstSeed = !db.prepare("SELECT 1 FROM settings WHERE key='productsOnSale'").get();
  const raw = firstSeed ? [...new Set((env.PRODUCTS_ON_SALE ?? 'pack').split(',').map(s => s.trim()).filter(Boolean))] : [];
  const unknown = raw.filter(id => !knownIds.has(id));
  if (unknown.length) console.warn(`Ignored ${unknown.length} unknown product id(s) in PRODUCTS_ON_SALE`);
  const initial = {
    salesEnabled: true, restoreEnabled: true, productsOnSale: raw.filter(id => knownIds.has(id)), portfolioVisible: false,
    banner: { enabled: false, text: '', tone: 'info', linkUrl: null, linkLabel: null },
    links: Object.fromEntries([['waitlist', env.NEXT_PUBLIC_WAITLIST_URL], ['alerts', env.NEXT_PUBLIC_ALERTS_URL], ['feedback', env.NEXT_PUBLIC_FEEDBACK_URL]].map(([key, value]) => [key, value && url(value) ? value : null])),
  };
  const insert = db.prepare('INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)');
  for (const key of keys) insert.run(key, JSON.stringify(initial[key]));
}
export function readSettings(db) {
  const rows = db.prepare('SELECT key,value FROM settings').all();
  return Object.fromEntries(rows.filter(row => keys.includes(row.key)).map(row => [row.key, JSON.parse(row.value)]));
}
export function updateSettings(db, input, knownIds) {
  for (const [key, value] of Object.entries(input)) {
    if (!keys.includes(key)) invalid(key);
    if (key === 'salesEnabled' || key === 'restoreEnabled' || key === 'portfolioVisible') {
      if (typeof value !== 'boolean') invalid(key);
    } else if (key === 'productsOnSale') {
      if (!Array.isArray(value) || value.some(id => typeof id !== 'string')) invalid(key);
      input[key] = [...new Set(value.filter(id => knownIds.has(id)))];
    } else if (key === 'banner') {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'enabled,linkLabel,linkUrl,text,tone' || typeof value.enabled !== 'boolean' || typeof value.text !== 'string' || value.text.length > 280 || !['info','warn'].includes(value.tone) || !bannerUrl(value.linkUrl) || !(value.linkLabel === null || (typeof value.linkLabel === 'string' && value.linkLabel.length <= 60))) invalid(key);
    } else if (key === 'links') {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'alerts,feedback,waitlist' || !Object.values(value).every(url)) invalid(key);
    }
  }
  const write = db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const [key, value] of Object.entries(input)) write.run(key, JSON.stringify(value));
  return readSettings(db);
}
