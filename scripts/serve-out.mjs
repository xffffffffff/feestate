// Local preview of out/ that behaves like the production nginx container:
// directories redirect to a trailing slash, missing paths return a real 404.
// Usage: npm run build && npm run preview   (PORT=4173 by default)
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'out');
const port = Number(process.env.PORT || 4173);
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.png': 'image/png', '.woff2': 'font/woff2',
};

async function send(res, status, file) {
  const body = await readFile(file);
  res.writeHead(status, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(body);
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const path = normalize(decodeURIComponent(url.pathname));
    const file = join(root, path);
    if (!file.startsWith(root)) throw new Error('outside root');
    if (path === '/healthz') return res.writeHead(200, { 'content-type': 'text/plain' }).end('ok\n');
    const s = await stat(file).catch(() => null);
    if (s?.isDirectory()) {
      if (!path.endsWith('/')) return res.writeHead(301, { location: `${path}/${url.search}` }).end();
      return await send(res, 200, join(file, 'index.html'));
    }
    if (s?.isFile()) return await send(res, 200, file);
    return await send(res, 404, join(root, '404.html'));
  } catch {
    try { await send(res, 404, join(root, '404.html')); } catch { res.writeHead(404).end('Not found'); }
  }
}).listen(port, process.env.HOST || 'localhost', () => console.log(`Serving out/ at http://localhost:${port}`));
