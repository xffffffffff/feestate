const endpoint = 'https://searchconsole.googleapis.com/v1/urlInspection/index:inspect';
const fields = ['verdict', 'coverageState', 'indexingState', 'robotsTxtState', 'pageFetchState',
  'lastCrawlTime', 'googleCanonical', 'userCanonical'];
const empty = Object.fromEntries(fields.map(field => [field, null]));
const upstreamError = { error: 'upstream_error' };
const day = 86400000;
const concurrency = 4;

export function createInspect({ db, siteUrl, property, configured, clock = Date.now, http = fetch, accessToken }) {
  const base = siteUrl.href.replace(/\/$/, '');
  const read = db.prepare('SELECT data, inspected_at FROM url_inspections WHERE path=?');
  const save = db.prepare(`INSERT INTO url_inspections(path,data,inspected_at) VALUES (?,?,?)
    ON CONFLICT(path) DO UPDATE SET data=excluded.data, inspected_at=excluded.inspected_at`);
  // All admin requests share the four slots and can join an inspection of the same path.
  const running = new Map();

  async function check(path, { startBefore, finishBy, signal }) {
    const data = {};
    try {
      const token = await accessToken();
      if (signal.aborted || clock() >= startBefore) return { pending: true };
      const response = await http(endpoint, {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ inspectionUrl: base + path, siteUrl: property, languageCode: 'en-US' }),
        signal, redirect: 'error',
      });
      if (!response.ok) return upstreamError;
      const { inspectionResult } = await response.json();
      if (!inspectionResult || typeof inspectionResult !== 'object' || Array.isArray(inspectionResult)) return upstreamError;
      const status = inspectionResult.indexStatusResult ?? {};
      if (typeof status !== 'object' || Array.isArray(status)) return upstreamError;
      for (const field of fields) {
        const value = status[field] ?? null;
        if (value !== null && typeof value !== 'string') return upstreamError;
        data[field] = value;
      }
    } catch { return upstreamError; }
    const now = clock();
    if (signal.aborted || now >= finishBy) return upstreamError;
    const inspectedAt = new Date(now).toISOString();
    save.run(path, JSON.stringify(data), inspectedAt);
    return { ...data, inspectedAt };
  }

  async function resolvePath(path, budget) {
    for (;;) {
      const cached = read.get(path);
      const now = clock();
      if (cached && now - Date.parse(cached.inspected_at) < day) {
        return { ...JSON.parse(cached.data), inspectedAt: cached.inspected_at };
      }
      if (budget.signal.aborted || now >= budget.startBefore) return { pending: true };
      if (running.has(path)) {
        const result = await Promise.race([running.get(path), budget.timeout]);
        if (result.pending) continue; // The other request ran out of start time waiting for a token.
        return result;
      }
      if (running.size < concurrency) {
        // The shared token exchange has its own timeout. Stop waiting for it at our deadline.
        const job = Promise.race([check(path, budget), budget.timeout]).finally(() => running.delete(path));
        running.set(path, job);
        return job;
      }
      await Promise.race([...running.values(), budget.timeout]);
    }
  }

  return async function inspect(input, startedAt = clock()) {
    const paths = input?.paths;
    if (!Array.isArray(paths) || paths.length < 1 || paths.length > 60 ||
        paths.some(path => typeof path !== 'string' || !/^\/[A-Za-z0-9/_.~-]{0,199}$/.test(path))) {
      throw Object.assign(new Error('Invalid paths'), { code: 'bad_request' });
    }
    if (!configured) return { configured };
    const startBefore = startedAt + 15000, finishBy = startedAt + 25000;
    const signal = AbortSignal.timeout(Math.max(0, finishBy - clock()));
    const timeout = new Promise(resolve => signal.addEventListener('abort', () => resolve(upstreamError), { once: true }));
    const budget = { startBefore, finishBy, signal, timeout };
    const results = [...new Set(paths)].map(path => ({ path, ...empty, inspectedAt: null, pending: false, error: null }));
    const remaining = results.values();
    async function worker() {
      for (const row of remaining) Object.assign(row, await resolvePath(row.path, budget));
    }
    await Promise.all(Array.from({ length: Math.min(concurrency, results.length) }, worker));
    return { configured, results };
  };
}
