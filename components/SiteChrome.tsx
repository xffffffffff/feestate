import Link from 'next/link';
import { longDate } from '@/engine/format';
import { RestoreLink } from '@/components/RestoreLink';
import { BRAND, SELLER_ADDRESS, SELLER_NAME, SELLER_REGISTRATION, STATES, YOUTUBE_CHANNEL_URL } from '@/lib/site';
import { getRuleset } from '@/rules';
import { getMenu, getPages } from '@/content';
import { HeaderNav } from './HeaderNav';
import { IfPortfolioVisible } from './IfPortfolioVisible';

export function SiteHeader({ state }: { state?: string }) {
  const live = STATES.filter((s) => s.live);
  // Pages outside a state (home, privacy, terms…) still get the full navigation while there is
  // only one state to navigate.
  const navState = state ?? (live.length === 1 ? live[0]!.slug : undefined);
  const info = navState ? STATES.find((s) => s.slug === navState) : undefined;
  const menu = navState ? getMenu(navState) : undefined;
  const href = (slug: string) => `/${navState}/${slug}/`;
  return (
    <header className="site-header">
      <div className="wrap hdr">
        <Link className="brand" href="/">
          {/* Decorative: the name follows, so screen readers hear it once. */}
          <img className="brand-mark" src="/brand-mark.png" alt="" width={28} height={28} />
          <span>
            Fee<span style={{ color: 'var(--ink)' }}>State</span>
          </span>
        </Link>
        {info ? (
          <Link className="hdr-state" href={`/${navState}/`} title={`${info.name} rules and tools`}>
            {info.label}
          </Link>
        ) : null}
        {navState && menu ? (
          <HeaderNav
            checker={{ href: `/${navState}/#checker`, label: 'Check my fees' }}
            groups={menu.guides.map((g) => ({ title: g.title, items: g.items.map((i) => ({ href: href(i.slug), label: i.label })) }))}
            links={menu.links.map((l) => ({ href: href(l.slug), label: l.label, requires: l.requires }))}
            restoreHref="/unlock/"
          />
        ) : (
          <nav className="hdr-states" aria-label="States">
            {live.map((s) => (
              <Link key={s.slug} className="hdr-link" href={`/${s.slug}/`}>
                {s.name}
              </Link>
            ))}
          </nav>
        )}
      </div>
    </header>
  );
}

export function SiteFooter({ state }: { state?: string }) {
  const rs = state ? getRuleset(state) : null;
  const pages = state ? getPages(state).filter((p) => p.group !== 'item') : [];
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="cols">
          <div>
            <h2>{BRAND}</h2>
            <p>
              General information, not legal advice. This site checks Illinois §35 and selected
              Chicago RLTO and Cook County RTLO rules on late fees, deposits, and move-in fees. Other
              applicable requirements are not assessed. It does not create an attorney-client
              relationship, and a result here does not mean a lease complies with the law.
            </p>
            {rs ? (
              <p className="small">
                {rs.meta.stateName} rules version {rs.meta.version} · last checked against the statute{' '}
                {longDate(rs.meta.lastVerified)} ·{' '}
                <Link href={`/${state}/methodology/`}>how we check</Link>
              </p>
            ) : null}
            <p className="small">
              {BRAND} is operated by {SELLER_NAME}. {SELLER_REGISTRATION}. Registered office:{' '}
              {SELLER_ADDRESS}.
            </p>
          </div>
          <div>
            <h2>{rs ? rs.meta.stateName : 'States'}</h2>
            <ul>
              {state ? (
                <>
                  <li>
                    <Link href={`/${state}/`}>Fee checker</Link>
                  </li>
                  {pages.map((p) => {
                    const item = (
                      <li key={p.slug}>
                        <Link href={`/${state}/${p.slug}/`}>{p.short}</Link>
                      </li>
                    );
                    return p.noindex ? <IfPortfolioVisible key={p.slug}>{item}</IfPortfolioVisible> : item;
                  })}
                </>
              ) : (
                STATES.filter((s) => s.live).map((s) => (
                  <li key={s.slug}>
                    <Link href={`/${s.slug}/`}>{s.name}</Link>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <h2>Site</h2>
            <ul>
              <li>
                <Link href="/">Home</Link>
              </li>
              <li>
                <Link href="/about/">About</Link>
              </li>
              <li>
                <Link href="/privacy/">Privacy</Link>
              </li>
              <li>
                <Link href="/terms/">Terms of sale</Link>
              </li>
              <li>
                <RestoreLink>Restore a purchase</RestoreLink>
              </li>
              <li>
                <a href={YOUTUBE_CHANNEL_URL} rel="noopener noreferrer">
                  Videos on YouTube
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>
    </footer>
  );
}
