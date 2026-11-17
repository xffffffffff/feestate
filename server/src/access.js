import { createPublicKey, verify } from 'node:crypto';

export function createAccessVerifier({ env, clock = () => Date.now(), fetchJwks = async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error('Access keys unavailable');
  return response.json();
} }) {
  const domain = (env.CF_ACCESS_TEAM_DOMAIN || '').replace(/^https:\/\//, '').replace(/\/$/, '');
  const issuer = `https://${domain}`;
  const allowed = new Set((env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean));
  let keys = new Map(), lastRefresh = -Infinity;
  async function refresh() {
    if (clock() - lastRefresh < 60000) return;
    lastRefresh = clock();
    const jwks = await fetchJwks(`${issuer}/cdn-cgi/access/certs`);
    if (!Array.isArray(jwks?.keys)) throw new Error('Invalid Access keys');
    keys = new Map(jwks.keys.filter(key => key.kid && key.kty === 'RSA').map(key => [key.kid, createPublicKey({ key, format: 'jwk' })]));
  }
  return async token => {
    if (typeof token !== 'string') return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    try {
      const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString());
      if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
      if (!keys.has(header.kid)) await refresh();
      const key = keys.get(header.kid);
      if (!key || !verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, Buffer.from(parts[2], 'base64url'))) return null;
      const now = clock() / 1000;
      if (payload.iss !== issuer || !(Array.isArray(payload.aud) ? payload.aud.includes(env.CF_ACCESS_AUD) : payload.aud === env.CF_ACCESS_AUD) || !Number.isFinite(payload.exp) || payload.exp <= now - 60 || payload.nbf !== undefined && (!Number.isFinite(payload.nbf) || payload.nbf > now + 60) || typeof payload.email !== 'string' || !payload.email.includes('@')) return null;
      const email = payload.email.trim().toLowerCase();
      if (allowed.size && !allowed.has(email)) return null;
      return { email };
    } catch { return null; }
  };
}
