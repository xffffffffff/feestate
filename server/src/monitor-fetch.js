import https from 'node:https';
import { Duplex, Readable } from 'node:stream';
import { createZstdDecompress } from 'node:zlib';
import { completeChain, currentlyValid, defaultTrustRoots, readPeerCertificate } from './monitor-chain.js';

const missingIssuer = new Set(['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY']);
const redirects = new Set([301, 302, 303, 307, 308]);
const networkCodes = new Set([
  'EADDRNOTAVAIL', 'EAI_AGAIN', 'EAI_FAIL', 'ECONNABORTED', 'ECONNREFUSED', 'ECONNRESET',
  'EHOSTDOWN', 'EHOSTUNREACH', 'ENETDOWN', 'ENETRESET', 'ENETUNREACH', 'ENOTFOUND', 'EPIPE',
  'EPROTO', 'ETIMEDOUT', 'ERR_SOCKET_CONNECTION_TIMEOUT',
]);
const tlsCodes = new Set([
  'DEPTH_ZERO_SELF_SIGNED_CERT', 'SELF_SIGNED_CERT_IN_CHAIN', 'INVALID_CA', 'INVALID_NON_CA',
  'INVALID_PURPOSE', 'INVALID_EXTENSION', 'INVALID_POLICY_EXTENSION', 'PATH_LENGTH_EXCEEDED',
  'HOSTNAME_MISMATCH', 'IP_ADDRESS_MISMATCH', 'NO_ISSUER_PUBLIC_KEY', 'SUBJECT_ISSUER_MISMATCH',
  'UNHANDLED_CRITICAL_EXTENSION', 'CA_KEY_TOO_SMALL', 'EE_KEY_TOO_SMALL', 'CA_MD_TOO_WEAK',
]);
const tlsPrefixes = /^(?:ERR_TLS_|ERR_SSL_|ERR_OSSL_|CERT_|CRL_|UNABLE_TO_|ERROR_IN_CERT_|ERROR_IN_CRL_|KEYUSAGE_|AKID_|OCSP_)/;
const isTLSCode = code => tlsCodes.has(code) || tlsPrefixes.test(code);

export class InvalidResponse extends Error {}
class HTTPError extends Error {
  constructor(status) { super(); this.status = status; }
}
class ChainCompletionError extends Error {
  constructor(code) { super(); this.code = code; }
}

function errorCode(error) {
  const code = error?.code ?? error?.cause?.code;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{1,63}$/.test(code) ? code : '';
}

export function failureReason(error) {
  if (error instanceof InvalidResponse) return 'Invalid response';
  if (error instanceof HTTPError && Number.isInteger(error.status) && error.status >= 100 && error.status <= 599) {
    return `HTTP ${error.status}`;
  }
  if (error?.name === 'TimeoutError' || error?.cause?.name === 'TimeoutError') return 'Timed out';
  const code = errorCode(error);
  if (code === 'Z_DATA_ERROR' || code === 'Z_BUF_ERROR') return 'Invalid response';
  if (isTLSCode(code)) return `TLS error: ${code}${error instanceof ChainCompletionError ? ' (chain completion failed)' : ''}`;
  if (networkCodes.has(code) || code.startsWith('UND_ERR_')) return `Network error: ${code}`;
  return 'Fetch failed';
}

// https.get returns wire bytes. Preserve fetch's decoded body if the source compresses
// the response even when asked for identity, so a transport change cannot change a hash.
function decodedBody(res) {
  let body = Readable.toWeb(res);
  const encodings = (res.headers['content-encoding'] ?? 'identity').toLowerCase().split(',');
  for (const token of encodings.reverse()) {
    const encoding = token.trim();
    if (encoding === 'identity') continue;
    const decoder = encoding === 'zstd' ? Duplex.toWeb(createZstdDecompress())
      : new DecompressionStream(encoding === 'br' ? 'brotli' : encoding);
    body = body.pipeThrough(decoder);
  }
  return body;
}

// Make one strictly authenticated request. Redirects share the caller's deadline.
export function strictRequest(url, { headers, signal, ca, createConnection }) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, {
      headers: { ...headers, 'Accept-Encoding': 'identity' }, signal, ca, createConnection,
      rejectUnauthorized: true, allowPartialTrustChain: false,
    }, res => {
      const status = res.statusCode;
      try {
        const hasBody = status >= 200 && status < 300 && status !== 204 && status !== 205;
        if (!hasBody) res.destroy();
        resolve(new Response(hasBody ? decodedBody(res) : null, { status, headers: res.headers }));
      } catch {
        res.destroy();
        reject(new InvalidResponse());
      }
    });
    req.on('upgrade', (res, socket) => { socket.destroy(); reject(new HTTPError(res.statusCode)); });
    req.on('error', reject);
  });
}

export function createMonitorFetch({
  fetchSource = fetch, readPeer = readPeerCertificate, fetchIssuer = fetch,
  getTrustRoots = defaultTrustRoots, requestStrict = strictRequest,
}) {
  const cache = new Map();

  async function request(address, options) {
    const url = new URL(address);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid source URL');
    const cachedPEM = [];
    for (const [fingerprint, { cert, hostnames }] of cache) {
      if (!currentlyValid(cert)) cache.delete(fingerprint);
      else if (hostnames.has(url.hostname)) cachedPEM.push(cert.toString());
    }
    let roots, missingCode;
    try {
      if (cachedPEM.length) {
        roots = getTrustRoots();
        return await requestStrict(url, { ...options, ca: [...roots, ...cachedPEM] });
      }
      return await fetchSource(address, options);
    } catch (error) {
      missingCode = errorCode(error);
      if (!missingIssuer.has(missingCode)) throw error;
    }

    let chain;
    try {
      roots ??= getTrustRoots();
      const leaf = await readPeer(url, options.signal);
      chain = await completeChain(leaf, roots, options.signal, fetchIssuer);
    } catch {
      throw new ChainCompletionError(missingCode);
    }
    try {
      const response = await requestStrict(url, {
        ...options, ca: [...roots, ...cachedPEM, ...chain.map(cert => cert.toString())],
      });
      for (const cert of chain) {
        const cached = cache.get(cert.fingerprint256);
        if (cached) cached.hostnames.add(url.hostname);
        else cache.set(cert.fingerprint256, { cert, hostnames: new Set([url.hostname]) });
      }
      return response;
    } catch (error) {
      const code = errorCode(error);
      if (isTLSCode(code)) throw new ChainCompletionError(code);
      throw error;
    }
  }

  return async function fetchBytes(sourceURL) {
    let address = sourceURL;
    const signal = AbortSignal.timeout(30_000);
    const options = {
      headers: { 'User-Agent': 'FeeState law monitor (https://feestate.com)' },
      signal, redirect: 'manual', credentials: 'omit',
    };
    try {
      for (let hops = 0; ; hops++) {
        const response = await request(address, options);
        if (response.ok) return Buffer.from(await response.arrayBuffer());
        await response.body?.cancel().catch(() => {});
        const status = response.status;
        const location = redirects.has(status) && response.headers?.get('location');
        if (location && hops < 5) {
          const next = URL.parse(location, address);
          if (next?.protocol === 'https:' && !next.username && !next.password) {
            address = next.href;
            continue;
          }
        }
        throw new HTTPError(status);
      }
    } catch (error) {
      signal.throwIfAborted();
      throw error;
    }
  };
}
