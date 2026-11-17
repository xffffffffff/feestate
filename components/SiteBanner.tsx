'use client';

import { useSiteConfig } from '@/lib/siteConfig';

/** Site-wide notice set in the admin console. Plain text; nothing shown when it is off. */
export function SiteBanner() {
  const { banner } = useSiteConfig();
  if (!banner) return null;
  // Only https:// links or paths on this site; anything else (javascript:, data: …) is dropped.
  const href = banner.linkUrl && (/^https:\/\/[^\s]+$/i.test(banner.linkUrl) || /^\/(?!\/)[^\s]*$/.test(banner.linkUrl)) ? banner.linkUrl : null;
  return (
    <div className={`site-banner ${banner.tone === 'warn' ? 'warn' : 'info'}`} role="region" aria-label="Site notice">
      <div className="wrap">
        <span>{banner.text}</span>
        {href ? (
          <>
            {' '}
            <a href={href}>{banner.linkLabel || 'Read more'}</a>
          </>
        ) : null}
      </div>
    </div>
  );
}
