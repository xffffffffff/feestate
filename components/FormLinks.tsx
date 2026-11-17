'use client';

import { useSiteConfig } from '@/lib/siteConfig';

/** "Email me when the rules change", from the admin console's form links. Nothing when unset. */
export function AlertsLink({ className = 'btn secondary' }: { className?: string }) {
  const { links } = useSiteConfig();
  if (!links.alerts) return null;
  return (
    <a className={className} href={links.alerts} target="_blank" rel="noopener noreferrer">
      Email me when the rules change
    </a>
  );
}
