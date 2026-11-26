import { X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';
import tls from 'node:tls';

export const defaultTrustRoots = () => tls.getCACertificates?.('default') ?? tls.rootCertificates;

// This socket only reads the certificate from the handshake. It never carries HTTP.
export function readPeerCertificate(url, signal, connect = tls.connect) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  return new Promise((resolve, reject) => {
    const socket = connect({
      host, port: Number(url.port || 443), servername: isIP(host) ? undefined : host,
      rejectUnauthorized: false, signal,
    });
    socket.once('error', reject);
    socket.once('secureConnect', () => {
      try {
        resolve(socket.getPeerX509Certificate());
      } catch (error) {
        reject(error);
      } finally {
        socket.destroy();
      }
    });
  });
}

function issuerURL(cert) {
  for (const match of (cert.infoAccess ?? '').matchAll(/^CA Issuers - URI:(.+)$/gm)) {
    const value = match[1];
    const url = URL.parse(value.startsWith('"') ? JSON.parse(value) : value);
    if (url && ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url;
  }
  throw new Error('Missing issuer URI');
}

async function downloadIssuer(cert, signal, fetchIssuer) {
  const response = await fetchIssuer(issuerURL(cert), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    credentials: 'omit',
  });
  const limit = 64 * 1024;
  if (!response.ok || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel();
    throw new Error('Invalid issuer response');
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.byteLength;
    if (length > limit) throw new Error('Issuer too large');
    chunks.push(chunk);
  }
  return new X509Certificate(Buffer.concat(chunks, length));
}

export function currentlyValid(cert) {
  const now = Date.now();
  return cert.validFromDate <= now && now <= cert.validToDate;
}

function signedBy(child, parent) {
  return child.issuer === parent.subject && child.checkIssued(parent) && child.verify(parent.publicKey);
}

export async function completeChain(leaf, trustRoots, signal, fetchIssuer) {
  const roots = trustRoots.map(pem => new X509Certificate(pem));
  const intermediates = [];
  let child = leaf;
  while (intermediates.length < 2) {
    const issuer = child.issuerCertificate ?? await downloadIssuer(child, signal, fetchIssuer);
    if (!issuer.ca || issuer.subject === issuer.issuer || !currentlyValid(issuer) || !signedBy(child, issuer)) {
      throw new Error('Invalid intermediate');
    }
    intermediates.push(issuer);
    if (roots.some(root => root.subject === root.issuer && root.ca && currentlyValid(root) && signedBy(issuer, root))) {
      return intermediates;
    }
    child = issuer;
  }
  throw new Error('Missing trusted root');
}
