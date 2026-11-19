import { describe, expect, it } from 'vitest';
import { CONSENT_REQUIRED_REGIONS } from '@/components/Analytics';

describe('analytics consent regions', () => {
  it('asks for consent in the EEA, the UK and Switzerland, not in the US', () => {
    for (const r of ['GB', 'DE', 'FR', 'IE', 'NO', 'CH']) expect(CONSENT_REQUIRED_REGIONS).toContain(r);
    expect(CONSENT_REQUIRED_REGIONS).not.toContain('US');
    expect(CONSENT_REQUIRED_REGIONS).toHaveLength(32); // 27 EU + IS, LI, NO + GB + CH
  });
});

// The restore page never runs analytics. A client-side link would carry over a container that
// another page has loaded, so every link there is a plain <a> (components/RestoreLink.tsx).
describe('links to the restore page', () => {
  it('are never client-side next/link links', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name)) {
          const src = readFileSync(p, 'utf8');
          if (/<Link[^>]*href=(["'`{])\/unlock/.test(src) || /router\.(push|replace)\(\s*['"`]\/unlock/.test(src)) offenders.push(p);
        }
      }
    };
    for (const d of ['app', 'components', 'content', 'lib']) walk(join(__dirname, '..', d));
    expect(offenders).toEqual([]);
  });
});
