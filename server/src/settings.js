const keys = ['salesEnabled', 'restoreEnabled', 'productsOnSale', 'portfolioVisible', 'banner', 'links', 'prices', 'promo'];
const has = (obj, key) => Object.hasOwn(obj, key);
const url = value => value === null || (typeof value === 'string' && value.length <= 500 && /^https:\/\/[^\s]+$/i.test(value) && (() => { try { const parsed = new URL(value); return parsed.protocol === 'https:' && !parsed.username && !parsed.password; } catch { return false; } })());
const bannerUrl = value => value === null || (typeof value === 'string' && (url(value) || (value.length <= 500 && /^\/(?!\/)[^\s]*$/.test(value))));
function invalid(field) { const error = new Error(`Invalid ${field}`); error.code = 'bad_request'; throw error; }
const validPrice = value => Number.isInteger(value) && value >= 50 && value <= 100000;
const objectWithKeys = (value, expected) => value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).sort().join(',') === expected;
function instant(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) return null;
  const time = Date.parse(value);
  if (!Number.isFinite(time) || new Date(time).toISOString().slice(0,19) !== value.slice(0,19)) return null;
  return time;
}
export function effectivePrice(settings, productId, now) {
  const regularAmount = settings.prices[productId];
  const promo = settings.promo;
  const time = new Date(now).getTime();
  const applies = promo.enabled && promo.products.includes(productId) && (promo.startsAt === null || Date.parse(promo.startsAt) <= time) && time < Date.parse(promo.endsAt);
  return { amount: applies ? Math.min(promo.priceCents, regularAmount) : regularAmount,
    regularAmount, promo: applies ? { label: promo.label, endsAt: promo.endsAt } : null };
}
export function seedSettings(db, env, knownIds) {
  const firstSeed = !db.prepare("SELECT 1 FROM settings WHERE key='productsOnSale'").get();
  const raw = firstSeed ? [...new Set((env.PRODUCTS_ON_SALE ?? 'pack').split(',').map(s => s.trim()).filter(Boolean))] : [];
  const unknown = raw.filter(id => !knownIds.has(id));
  if (unknown.length) console.warn(`Ignored ${unknown.length} unknown product id(s) in PRODUCTS_ON_SALE`);
  const initial = {
    salesEnabled: true, restoreEnabled: true, productsOnSale: raw.filter(id => knownIds.has(id)), portfolioVisible: false,
    banner: { enabled: false, text: '', tone: 'info', linkUrl: null, linkLabel: null, endsAt: null },
    links: Object.fromEntries([['waitlist', env.NEXT_PUBLIC_WAITLIST_URL], ['alerts', env.NEXT_PUBLIC_ALERTS_URL], ['feedback', env.NEXT_PUBLIC_FEEDBACK_URL]].map(([key, value]) => [key, value && url(value) ? value : null])),
    promo: { enabled: false, label: '', priceCents: null, products: [], startsAt: null, endsAt: null },
  };
  if (!db.prepare("SELECT 1 FROM settings WHERE key='prices'").get()) {
    initial.prices = { pack: Number(env.PRICE_PACK_CENTS ?? 3900), portfolio: Number(env.PRICE_PORTFOLIO_CENTS ?? 9900) };
    for (const [id, amount] of Object.entries(initial.prices)) if (!validPrice(amount)) invalid(`prices.${id}`);
  }
  const insert = db.prepare('INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)');
  for (const key of keys) if (initial[key] !== undefined) insert.run(key, JSON.stringify(initial[key]));
}
export function readSettings(db) {
  const rows = db.prepare('SELECT key,value FROM settings').all();
  const settings = Object.fromEntries(rows.filter(row => keys.includes(row.key)).map(row => [row.key, JSON.parse(row.value)]));
  settings.banner.endsAt ??= null;
  return settings;
}
export function updateSettings(db, input, knownIds, now = Date.now()) {
  for (const [key, value] of Object.entries(input)) {
    if (!keys.includes(key)) invalid(key);
    if (key === 'salesEnabled' || key === 'restoreEnabled' || key === 'portfolioVisible') {
      if (typeof value !== 'boolean') invalid(key);
    } else if (key === 'productsOnSale') {
      if (!Array.isArray(value) || value.some(id => typeof id !== 'string')) invalid(key);
      input[key] = [...new Set(value.filter(id => knownIds.has(id)))];
    } else if (key === 'banner') {
      const banner = { endsAt: null, ...value };
      if (!objectWithKeys(banner, 'enabled,endsAt,linkLabel,linkUrl,text,tone') || typeof banner.enabled !== 'boolean' || typeof banner.text !== 'string' || banner.text.length > 280 || !['info','warn'].includes(banner.tone) || !bannerUrl(banner.linkUrl) || !(banner.linkLabel === null || (typeof banner.linkLabel === 'string' && banner.linkLabel.length <= 60))) invalid(key);
      if (banner.endsAt !== null) {
        const end = instant(banner.endsAt);
        if (end === null || (banner.enabled && end <= now)) invalid('banner.endsAt');
      }
      input.banner = banner;
    } else if (key === 'links') {
      if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'alerts,feedback,waitlist' || !Object.values(value).every(url)) invalid(key);
    } else if (key === 'prices') {
      if (!objectWithKeys(value, 'pack,portfolio')) invalid('prices');
      for (const [id, amount] of Object.entries(value)) if (!validPrice(amount)) invalid(`prices.${id}`);
    } else if (key === 'promo') {
      if (!objectWithKeys(value, 'enabled,endsAt,label,priceCents,products,startsAt')) invalid('promo');
      if (typeof value.enabled !== 'boolean') invalid('promo.enabled');
      if (typeof value.label !== 'string' || value.label.length > 40 || /[\x00-\x1f\x7f<>]/.test(value.label)) invalid('promo.label');
      if (value.priceCents !== null && !validPrice(value.priceCents)) invalid('promo.priceCents');
      if (!Array.isArray(value.products) || value.products.some(id => typeof id !== 'string' || !knownIds.has(id))) invalid('promo.products');
      if (value.startsAt !== null && instant(value.startsAt) === null) invalid('promo.startsAt');
      if (value.endsAt !== null && instant(value.endsAt) === null) invalid('promo.endsAt');
    }
  }
  const combined = { ...readSettings(db), ...input };
  if (combined.promo.enabled && (has(input, 'promo') || has(input, 'prices'))) {
    if (has(input, 'promo') && (combined.promo.endsAt === null || instant(combined.promo.endsAt) <= (combined.promo.startsAt === null ? now : instant(combined.promo.startsAt)))) invalid('promo.endsAt');
    if (!validPrice(combined.promo.priceCents)) invalid('promo.priceCents');
    if (combined.promo.products.length === 0) invalid('promo.products');
    for (const id of combined.promo.products) if (combined.promo.priceCents >= combined.prices[id]) invalid('promo.priceCents');
  }
  const write = db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  for (const [key, value] of Object.entries(input)) write.run(key, JSON.stringify(value));
  return readSettings(db);
}
