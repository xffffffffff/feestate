import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { STATES } from '@/lib/site';
// Rendered by the root layout, outside the (site) group, so it brings the site stylesheet itself.
import './globals.css';

export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <section className="hero">
          <span className="eyebrow">404</span>
          <h1>That page does not exist.</h1>
          <p className="lede">The link may be old, or the address may have a typo.</p>
          <div className="btn-row">
            {STATES.filter((s) => s.live).map((s) => (
              <Link key={s.slug} className="btn" href={`/${s.slug}/`}>
                {s.name} fee checker
              </Link>
            ))}
            <Link className="btn secondary" href="/">
              All states
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
