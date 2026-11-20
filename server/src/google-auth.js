import { readFileSync } from 'node:fs';
import { sign } from 'node:crypto';

const tokenUrl = 'https://oauth2.googleapis.com/token';
const scopes = ['analytics.readonly', 'webmasters.readonly'].map(scope => 'https://www.googleapis.com/auth/' + scope);
const base64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

export function createGoogleAuth({ env, clock = Date.now, http = fetch }) {
  let token, expiresAt, pending;

  async function exchange() {
    try {
      const credentials = JSON.parse(readFileSync(env.GA4_CREDENTIALS_FILE, 'utf8'));
      const now = Math.floor(clock() / 1000);
      const claims = { iss: credentials.client_email, scope: scopes.join(' '), aud: tokenUrl, iat: now, exp: now + 3600 };
      const message = base64({ alg: 'RS256', typ: 'JWT' }) + '.' + base64(claims);
      const assertion = message + '.' + sign('RSA-SHA256', Buffer.from(message), credentials.private_key).toString('base64url');
      const response = await http(tokenUrl, {
        method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
        signal: AbortSignal.timeout(30000), redirect: 'error',
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (typeof result.access_token !== 'string' || !result.access_token) throw new Error();
      token = result.access_token;
      expiresAt = clock() + Number(result.expires_in ?? 3600) * 1000;
      return token;
    } catch {
      throw new Error('Google token unavailable');
    }
  }
  return function accessToken() {
    if (token && clock() < expiresAt - 60000) return token;
    pending ??= exchange().finally(() => { pending = null; });
    return pending;
  };
}
