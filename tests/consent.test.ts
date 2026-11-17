import { describe, expect, it } from 'vitest';
import { CONSENT_REQUIRED_REGIONS } from '@/components/Analytics';

describe('analytics consent regions', () => {
  it('asks for consent in the EEA, the UK and Switzerland, not in the US', () => {
    for (const r of ['GB', 'DE', 'FR', 'IE', 'NO', 'CH']) expect(CONSENT_REQUIRED_REGIONS).toContain(r);
    expect(CONSENT_REQUIRED_REGIONS).not.toContain('US');
    expect(CONSENT_REQUIRED_REGIONS).toHaveLength(32); // 27 EU + IS, LI, NO + GB + CH
  });
});
