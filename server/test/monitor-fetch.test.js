import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { duplexPair, Readable } from 'node:stream';
import test from 'node:test';
import tls from 'node:tls';
import { gzipSync } from 'node:zlib';
import { readPeerCertificate } from '../src/monitor-chain.js';
import { strictRequest } from '../src/monitor-fetch.js';
import { createMonitor } from '../src/monitor.js';
import { openStore } from '../src/storage.js';

const file = name => readFileSync(new URL(`./fixtures/monitor-tls/${name}.pem`, import.meta.url));
const cert = name => file(`${name}-cert`);
const der = name => new X509Certificate(cert(name)).raw;
const source = { id: 'local', label: 'Law', kind: 'html', url: 'https://localhost/law' };
const completionFailed = 'TLS error: UNABLE_TO_VERIFY_LEAF_SIGNATURE (chain completion failed)';

function monitorFixture(t, options) {
  const dir = mkdtempSync(join(tmpdir(), 'fs-monitor-'));
  const db = openStore(dir);
  const monitor = createMonitor({ db, env: {}, sources: [source], ...options });
  t.after(() => { monitor.close(); db.close(); rmSync(dir, { recursive: true, force: true }); });
  const baseline = () => db.prepare('SELECT hash, content, size FROM monitor_sources WHERE id=?').get(source.id);
  return { baseline, check: monitor.check };
}

// Deliver connections to real Node HTTP(S) servers without binding a port or using DNS.
function localSocket(server) {
  const [client, peer] = duplexPair();
  server.emit('connection', peer);
  return client;
}

function tlsFixture(t, {
  leaf = 'leaf', root = 'root', presentedIssuer, issuer = der('issuer'), hostname = 'localhost',
  serveLaw = (_req, res) => res.end('<main>Local law</main>'),
} = {}) {
  const downloads = [], requests = [], strictCAs = [], probes = [];
  const key = file('localhost-key');
  const presented = presentedIssuer ? Buffer.concat([cert(leaf), cert(presentedIssuer)]) : cert(leaf);
  const law = https.createServer({ key, cert: presented }, (req, res) => {
    requests.push({ path: req.url, headers: req.headers });
    serveLaw(req, res);
  });
  const aia = http.createServer((req, res) => {
    downloads.push(req.url);
    // Chunked encoding exercises the byte limit even without a Content-Length.
    res.writeHead(200, { 'Content-Type': 'application/pkix-cert', 'Transfer-Encoding': 'chunked' });
    res.end(req.url === '/upper.der' ? der('upper') : issuer);
  });
  const connect = options => tls.connect({
    ...options, servername: options.servername ?? options.host, socket: localSocket(law),
  });
  const monitor = monitorFixture(t, {
    sources: [{ ...source, url: `https://${hostname}/law` }],
    async fetchSource(url, options) {
      try {
        return await strictRequest(new URL(url), { ...options, ca: [cert(root)], createConnection: connect });
      } catch (cause) {
        throw new TypeError('fetch failed', { cause });
      }
    },
    chainOptions: {
      getTrustRoots: () => [cert(root)],
      readPeer(url, signal) {
        probes.push(url.host);
        return readPeerCertificate(url, signal, connect);
      },
      fetchIssuer(url, { signal }) {
        assert.equal(url.origin, 'http://127.0.0.1');
        return new Promise((resolve, reject) => {
          http.get(url, { signal, createConnection: () => localSocket(aia) }, res => {
            resolve(new Response(Readable.toWeb(res), { status: res.statusCode, headers: res.headers }));
          }).on('error', reject);
        });
      },
      requestStrict(url, options) {
        strictCAs.push(options.ca.map(pem => new X509Certificate(pem).fingerprint256));
        return strictRequest(url, { ...options, createConnection: connect });
      },
    },
  });
  return { ...monitor, downloads, requests, strictCAs, probes, rotate: () => law.setSecureContext({ key, cert: cert('rotated') }) };
}

test('leaf-only TLS establishes a baseline, reuses the intermediate and handles issuer rotation', async t => {
  const f = tlsFixture(t);
  for (let i = 0; i < 2; i++) {
    const state = await f.check();
    assert.equal(state.sources[0].lastError, null);
    assert.equal(state.events.length, 0);
    assert.equal(f.baseline().content, 'Local law');
  }
  assert.deepEqual(f.downloads, ['/issuer.der']);
  assert.deepEqual(f.probes, ['localhost']);
  assert.deepEqual(f.strictCAs[1], f.strictCAs[0]);
  assert.equal(f.strictCAs[0].length, 2);
  f.rotate();
  assert.equal((await f.check()).sources[0].lastError, null);
  assert.deepEqual(f.downloads, ['/issuer.der', '/upper.der']);
  assert.equal(f.requests.length, 3); // One content request per check, none on the probe.
  for (const { headers } of f.requests) {
    assert.equal(headers.cookie, undefined);
    assert.equal(headers['user-agent'], 'FeeState law monitor (https://feestate.com)');
  }
});

test('only the hostname that needed chain completion uses its cached intermediate until expiry', async t => {
  const other = { ...source, id: 'www', url: 'https://www.localhost/law' };
  const fetchHosts = [], strictHosts = [];
  const issuer = new X509Certificate(cert('issuer'));
  const fetchIssuer = t.mock.fn(() => new Response(issuer.raw));
  let missingIssuer = true;
  const f = monitorFixture(t, {
    sources: [source, other],
    fetchSource(address) {
      const { hostname } = new URL(address);
      fetchHosts.push(hostname);
      if (hostname === 'localhost' && missingIssuer) {
        throw Object.assign(new Error(), { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' });
      }
      return new Response('<main>Local law</main>');
    },
    chainOptions: {
      readPeer: () => new X509Certificate(cert('leaf')),
      getTrustRoots: () => [cert('root')],
      fetchIssuer,
      requestStrict(url, { ca }) {
        strictHosts.push(url.hostname);
        assert.ok(ca.includes(issuer.toString()));
        return new Response('<main>Local law</main>');
      },
    },
  });

  for (let round = 1; round <= 2; round++) {
    const state = await f.check();
    assert.deepEqual(state.sources.map(s => s.lastError), [null, null]);
    assert.deepEqual(fetchHosts, ['localhost', ...Array(round).fill('www.localhost')]);
    assert.deepEqual(strictHosts, Array(round).fill('localhost'));
    assert.equal(fetchIssuer.mock.callCount(), 1);
  }

  t.mock.method(Date, 'now', () => issuer.validToDate.getTime() + 1);
  missingIssuer = false;
  const state = await f.check();
  assert.deepEqual(state.sources.map(s => s.lastError), [null, null]);
  assert.deepEqual(fetchHosts.slice(3), ['localhost', 'www.localhost']);
  assert.equal(strictHosts.length, 2);
  assert.equal(fetchIssuer.mock.callCount(), 1);
});

test('both intermediate signatures must connect to a trusted root within two levels', async t => {
  const ok = tlsFixture(t, { issuer: der('lower') });
  assert.equal((await ok.check()).sources[0].lastError, null);
  assert.deepEqual(ok.downloads, ['/issuer.der', '/upper.der']);
  assert.equal(ok.strictCAs[0].length, 3);

  // This root has the expected subject but a different key. The upper CA also
  // has an AIA URI, which must never be followed for a third certificate.
  const bad = tlsFixture(t, { issuer: der('lower'), root: 'other-root' });
  assert.equal((await bad.check()).sources[0].lastError, completionFailed);
  assert.deepEqual(bad.downloads, ['/issuer.der', '/upper.der']);
  assert.deepEqual(bad.strictCAs, []);
});

test('a partially presented chain needs only the missing upper intermediate', async t => {
  const f = tlsFixture(t, { presentedIssuer: 'lower' });
  const state = await f.check();
  assert.equal(state.sources[0].lastError, null);
  assert.deepEqual(f.downloads, ['/upper.der']);
  assert.equal(f.baseline().content, 'Local law');

  const untrusted = tlsFixture(t, { presentedIssuer: 'lower', root: 'other-root' });
  assert.equal((await untrusted.check()).sources[0].lastError,
    'TLS error: UNABLE_TO_GET_ISSUER_CERT_LOCALLY (chain completion failed)');
  assert.deepEqual(untrusted.requests, []);
});

for (const [name, options] of [
  ['a non-CA certificate', { issuer: der('leaf') }],
  ['a self-signed certificate', { issuer: der('root') }],
  ['an expired intermediate', { issuer: der('expired-issuer') }],
  ['an untrusted issuer', { root: 'other-root' }],
  ['a missing AIA', { leaf: 'no-aia' }],
  ['an unparsable issuer', { issuer: Buffer.from('upstream response details') }],
  ['an oversized chunked issuer', { issuer: Buffer.concat([cert('issuer'), Buffer.alloc(65_537)]) }],
]) {
  test(`chain completion rejects ${name} before any content request`, async t => {
    const log = t.mock.method(console, 'error', () => {});
    const f = tlsFixture(t, options);
    const state = await f.check();
    assert.equal(state.sources[0].lastError, completionFailed);
    assert.equal(state.sources[0].failures, 1);
    assert.equal(state.events.length, 0);
    assert.equal(f.baseline().hash, null);
    assert.deepEqual(f.downloads, options.leaf === 'no-aia' ? [] : ['/issuer.der']);
    assert.deepEqual(f.requests, []);
    assert.deepEqual(f.strictCAs, []);
    assert.deepEqual(log.mock.calls.map(call => call.arguments), [['monitor fetch failed', 'local', completionFailed]]);
  });
}

test('the strict retry checks host identity and never trusts extra PEMs in an issuer response', async t => {
  const f = tlsFixture(t, { hostname: 'other.localhost', issuer: Buffer.concat([cert('issuer'), cert('other-root')]) });
  assert.equal((await f.check()).sources[0].lastError, 'TLS error: ERR_TLS_CERT_ALTNAME_INVALID (chain completion failed)');
  assert.deepEqual(f.requests, []);
  assert.deepEqual(f.strictCAs[0], ['root', 'issuer'].map(name => new X509Certificate(cert(name)).fingerprint256));
});

test('redirects keep the user agent, omit cookies and stop at five hops or a downgrade', async t => {
  let location = '/redirect';
  const f = tlsFixture(t, { serveLaw: (_req, res) => {
    res.writeHead(302, { location, 'Set-Cookie': 'private=value' });
    res.end();
  } });
  assert.equal((await f.check()).sources[0].lastError, 'HTTP 302');
  assert.equal(f.requests.length, 6);
  assert.ok(f.requests.every(({ headers }) => !headers.cookie && headers['user-agent'] === 'FeeState law monitor (https://feestate.com)'));
  location = 'http://localhost/insecure';
  assert.equal((await f.check()).sources[0].lastError, 'HTTP 302');
  assert.equal(f.requests.length, 7);
});

test('compression on a strict request preserves the baseline and malformed content cannot replace it', async t => {
  let compressed = false, body = Buffer.from('<main>Local law</main>');
  const f = tlsFixture(t, { serveLaw: (_req, res) => {
    if (compressed) res.setHeader('Content-Encoding', 'gzip');
    res.end(body);
  } });
  await f.check();
  const baseline = f.baseline();
  compressed = true;
  body = gzipSync(body);
  const valid = await f.check();
  assert.equal(valid.sources[0].lastError, null);
  assert.equal(valid.events.length, 0);
  assert.deepEqual(f.baseline(), baseline);

  body = Buffer.from('invalid compressed response');
  const invalid = await f.check();
  assert.equal(invalid.sources[0].lastError, 'Invalid response');
  assert.deepEqual(f.baseline(), baseline);
  assert.equal(invalid.events.length, 0);
});

test('AIA downloads have a 10 s deadline within the overall 30 s check deadline', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', ms => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('deadline', 'TimeoutError')), ms);
    return controller.signal;
  });
  let started = Promise.withResolvers();
  const stall = signal => {
    started.resolve(signal);
    return new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
  };
  let miss = true;
  const f = monitorFixture(t, {
    fetchSource(_url, { signal }) {
      if (!miss) return stall(signal);
      throw Object.assign(new Error(), { code: 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' });
    },
    chainOptions: {
      readPeer: () => new X509Certificate(cert('leaf')), getTrustRoots: () => [cert('root')],
      fetchIssuer: (_url, { signal }) => stall(signal),
    },
  });
  for (const [ms, expected] of [[10_000, completionFailed], [30_000, 'Timed out']]) {
    started = Promise.withResolvers();
    const check = f.check();
    const signal = await started.promise;
    t.mock.timers.tick(ms - 1);
    assert.equal(signal.aborted, false);
    t.mock.timers.tick(1);
    assert.equal((await check).sources[0].lastError, expected);
    miss = false;
  }
});

test('monitor stores and logs only classified failure labels and preserves the last successful baseline', async t => {
  const log = t.mock.method(console, 'error', () => {});
  let fetchSource = () => Response.json('Original');
  const f = monitorFixture(t, {
    sources: [{ ...source, kind: 'json' }],
    fetchSource: (...args) => fetchSource(...args),
    chainOptions: { readPeer: () => assert.fail('unexpected TLS probe') },
  });
  await f.check();
  const baseline = f.baseline();
  const withCode = code => Object.assign(new Error('private details'), { code });
  const fail = error => () => { throw error; };
  const cases = [
    [fail(new DOMException('private timeout', 'TimeoutError')), 'Timed out'],
    [() => new Response(null, { status: 503 }), 'HTTP 503'],
    [fail(new TypeError('fetch failed', { cause: withCode('ENOTFOUND') })), 'Network error: ENOTFOUND'],
    [fail(withCode('UND_ERR_SOCKET')), 'Network error: UND_ERR_SOCKET'],
    [fail(withCode('CERT_HAS_EXPIRED')), 'TLS error: CERT_HAS_EXPIRED'],
    [fail(withCode('UND_ERR_SOCKET\nsecret')), 'Fetch failed'],
    [fail(withCode('ERR_TLS_' + 'A'.repeat(60))), 'Fetch failed'],
    [fail(withCode('UNKNOWN_CODE')), 'Fetch failed'],
    [() => new Response(Buffer.from('"§"', 'latin1')), 'Invalid response'],
  ];
  for (const [index, [fetch, reason]] of cases.entries()) {
    fetchSource = fetch;
    const state = await f.check();
    assert.equal(state.sources[0].lastError, reason);
    assert.equal(state.sources[0].failures, index + 1);
    assert.deepEqual(log.mock.calls.at(-1).arguments, ['monitor fetch failed', 'local', reason]);
    assert.deepEqual(f.baseline(), baseline);
    assert.equal(state.events.length, 0);
  }
});

test('HTML with a non-UTF-8 byte establishes a stable baseline', async t => {
  const body = Buffer.from('<main>§ 35</main>', 'latin1');
  const f = monitorFixture(t, { fetchSource: () => new Response(body) });
  const first = await f.check();
  assert.equal(first.sources[0].lastError, null);
  assert.equal(first.events.length, 0);
  const baseline = f.baseline();
  assert.equal(baseline.content, '\uFFFD 35');
  assert.match(baseline.hash, /^[0-9a-f]{64}$/);

  const second = await f.check();
  assert.equal(second.sources[0].lastError, null);
  assert.equal(second.events.length, 0);
  assert.deepEqual(f.baseline(), baseline);
});
