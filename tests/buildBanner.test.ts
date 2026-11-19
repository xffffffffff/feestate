import { describe, expect, it } from 'vitest';
import { bannerFromConfig, parseBuildBanner } from '@/lib/buildBanner';

const on = { enabled: true, text: 'Launch offer', tone: 'info', linkUrl: '/il/landlord-pack/', linkLabel: 'See the pack' };

describe('build-time banner', () => {
  it('keeps a banner that is switched on and has text', () => {
    expect(bannerFromConfig({ site: { banner: on } })).toEqual(on);
  });

  it('drops a banner that is off, empty or malformed', () => {
    expect(bannerFromConfig({ site: { banner: { ...on, enabled: false } } })).toBeNull();
    expect(bannerFromConfig({ site: { banner: { ...on, text: '  ' } } })).toBeNull();
    expect(bannerFromConfig({ site: {} })).toBeNull();
    expect(bannerFromConfig(null)).toBeNull();
  });

  it('only accepts the two tones and caps the text', () => {
    const b = bannerFromConfig({ site: { banner: { ...on, tone: 'loud', text: 'x'.repeat(400) } } });
    expect(b?.tone).toBe('info');
    expect(b?.text).toHaveLength(280);
  });

  it('reads back what the build wrote, and treats a missing value as no banner', () => {
    expect(parseBuildBanner(JSON.stringify(on))).toEqual(on);
    expect(parseBuildBanner('')).toBeNull();
    expect(parseBuildBanner(undefined)).toBeNull();
    expect(parseBuildBanner('{')).toBeNull();
  });
});
