import { request } from 'node:http';
import { duplexPair } from 'node:stream';
import { text } from 'node:stream/consumers';

// Exercise Node's HTTP client and server over a local stream without binding a port.
export async function callApi(server, path, method = 'GET', value, headers = {}) {
  const res = await new Promise((resolve, reject) => {
    const req = request({
      path, method, headers: { ...(value !== undefined && { 'Content-Type': 'application/json' }), ...headers, Connection: 'close' },
      createConnection() {
        const [client, peer] = duplexPair();
        peer.remoteAddress = '127.0.0.1';
        server.emit('connection', peer);
        return client;
      },
    }, resolve);
    req.on('error', reject);
    req.end(JSON.stringify(value));
  });
  const raw = await text(res);
  return { status: res.statusCode, body: raw ? JSON.parse(raw) : null, headers: new Headers(res.headers) };
}
