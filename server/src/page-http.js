import http from 'node:http';
import https from 'node:https';
import { Duplex, Readable } from 'node:stream';
import { createZstdDecompress } from 'node:zlib';
import { lookup } from 'node:dns';
import { BlockList, isIP } from 'node:net';

export class InvalidResponse extends Error {}
export class HTTPError extends Error {
  constructor(status) { super(); this.status = status; }
}

// Node HTTP clients return wire bytes. Preserve fetch's decoded body if the source compresses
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

function request(transport, url, { headers, signal, ca, createConnection, lookup }) {
  return new Promise((resolve, reject) => {
    const req = transport.get(url, {
      headers: { ...headers, 'Accept-Encoding': 'identity' }, signal, ca, createConnection,
      rejectUnauthorized: true, allowPartialTrustChain: false, ...(lookup && { lookup, agent: false }),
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

// The law monitor's TLS chain retry is always HTTPS.
export function strictRequest(url, options) {
  return request(https, url, options);
}

// These URLs can come from an upstream answer. Check the actual addresses handed
// to the socket, including after redirects, without doing a second DNS lookup.
const privateIPs = new BlockList();
for (const [address, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10],
  ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) privateIPs.addSubnet(address, bits);
const globalV6 = new BlockList();
globalV6.addSubnet('2000::', 3, 'ipv6');
privateIPs.addSubnet('2001::', 32, 'ipv6');
privateIPs.addSubnet('2002::', 16, 'ipv6');
function publicIP(address) {
  if (isIP(address) === 4) return !privateIPs.check(address);
  return globalV6.check(address, 'ipv6') && !privateIPs.check(address, 'ipv6');
}
function publicLookup(host, options, callback) {
  lookup(host, { ...options, all: true }, (error, records) => {
    if (error) return callback(error);
    const addresses = records.filter(record => publicIP(record.address));
    if (!addresses.length) return callback(new Error('upstream_error'));
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}
export function publicPageHttp(url, options) {
  const target = new URL(url);
  const host = target.hostname.replace(/^\[|\]$/g, '');
  if (isIP(host) && !publicIP(host)) throw new Error('upstream_error');
  return request(target.protocol === 'http:' ? http : https, target, { ...options, lookup: publicLookup });
}
