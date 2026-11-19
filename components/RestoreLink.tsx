import type { ReactNode } from 'react';

/**
 * A link to the restore page, always as a full page load (a plain <a>, not next/link): the page
 * the visitor comes from may have loaded Google Tag Manager, and a client-side move would carry
 * it over. /unlock/ must never run analytics (components/Analytics.tsx, privacy page).
 */
export function RestoreLink({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return (
    <a className={className} href="/unlock/" onClick={onClick}>
      {children}
    </a>
  );
}
