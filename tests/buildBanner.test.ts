import { describe, expect, it } from 'vitest';
import { bannerFromConfig, parseBuildBanner } from '@/lib/buildBanner';

const on = { enabled: true, text: 'Launch offer', tone: 'info', linkUrl: '/il/landlord-pack/', linkLabel: 'See the pack' };

describe('build-time banner', () => {
  it('keeps a banner that is switched on and has text', () => {
    expect(bannerFromConfig({ site: { banner: on } })).toEqual({ ...on, endsAt: null });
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
    expect(parseBuildBanner(JSON.stringify(on))).toEqual({ ...on, endsAt: null });
    expect(parseBuildBanner('')).toBeNull();
    expect(parseBuildBanner(undefined)).toBeNull();
    expect(parseBuildBanner('{')).toBeNull();
  });
});

describe('banner end time (admin-api v1.2)', () => {
  const base = { enabled: true, text: 'Launch offer ends soon', tone: 'info', linkUrl: null, linkLabel: null };
  it('keeps the end time, and drops the banner once it has passed when given the time', () => {
    const b = bannerFromConfig({ site: { banner: { ...base, endsAt: '2027-01-01T06:00:00Z' } } });
    expect(b?.endsAt).toBe('2027-01-01T06:00:00Z');
    expect(bannerFromConfig({ site: { banner: { ...base, endsAt: '2027-01-01T06:00:00Z' } } }, Date.parse('2027-01-01T06:00:00Z'))).toBeNull();
    expect(bannerFromConfig({ site: { banner: { ...base, endsAt: '2027-01-01T06:00:00Z' } } }, Date.parse('2026-12-31T00:00:00Z'))).not.toBeNull();
  });
  it('reads a banner without an end time (v1.1 backend) as never ending', () => {
    expect(bannerFromConfig({ site: { banner: base } }, Date.now())?.endsAt).toBeNull();
  });
});
