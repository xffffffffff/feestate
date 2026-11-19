// The site banner read from /api/config. The build reads it once so the static HTML shows it from
// the first paint; in the browser the answer at page load still wins. A banner changed in the
// admin console reaches the static HTML at the next build.
// No imports and no 'use client': next.config.ts loads this file too.

export interface SiteBannerSetting {
  enabled: boolean;
  text: string;
  tone: 'info' | 'warn';
  linkUrl: string | null;
  linkLabel: string | null;
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** The banner to show from a /api/config answer, or null when it is off, empty or malformed. */
export function bannerFromConfig(config: unknown): SiteBannerSetting | null {
  const b = (config as { site?: { banner?: Record<string, unknown> } } | null)?.site?.banner;
  const text = str(b?.text, 280);
  if (!b || b.enabled !== true || !text) return null;
  return {
    enabled: true,
    text,
    tone: b.tone === 'warn' ? 'warn' : 'info',
    linkUrl: str(b.linkUrl, 500),
    linkLabel: str(b.linkLabel, 60),
  };
}

/** Reads the value next.config.ts put into NEXT_PUBLIC_BUILD_BANNER. */
export function parseBuildBanner(raw: string | undefined): SiteBannerSetting | null {
  if (!raw) return null;
  try {
    return bannerFromConfig({ site: { banner: JSON.parse(raw) } });
  } catch {
    return null;
  }
}
