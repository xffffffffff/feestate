'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useSiteConfig } from '@/lib/siteConfig';

export interface NavLink {
  href: string;
  label: string;
  /** Shown only while the admin console has this switched on. */
  requires?: 'portfolio';
}
export interface NavGroup {
  title: string;
  items: NavLink[];
}

/**
 * Header navigation: a guides dropdown, two links and one call to action on wide screens;
 * the call to action and a menu button on narrow ones. One panel is open at a time.
 */
export function HeaderNav({
  checker,
  groups,
  links,
  restoreHref,
}: {
  checker: NavLink;
  groups: NavGroup[];
  links: NavLink[];
  restoreHref: string;
}) {
  const [open, setOpen] = useState<'guides' | 'menu' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const guidesButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const pathname = usePathname();
  const { portfolioVisible } = useSiteConfig();
  links = links.filter((l) => !l.requires || (l.requires === 'portfolio' && portfolioVisible));
  const here = (href: string) => (pathname === href.split('#')[0] ? ('page' as const) : undefined);
  const inGuides = groups.some((g) => g.items.some((i) => here(i.href)));

  // Close when the page changes, on Escape (returning focus to the button), and on a click outside.
  useEffect(() => setOpen(null), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      (open === 'guides' ? guidesButton : menuButton).current?.focus();
      setOpen(null);
    };
    const onPointer = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [open]);

  const guideColumns = (
    <div className="hdr-groups">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="hdr-group-title" id={`hdr-g-${g.title.replace(/\W+/g, '-').toLowerCase()}`}>
            {g.title}
          </p>
          <ul aria-labelledby={`hdr-g-${g.title.replace(/\W+/g, '-').toLowerCase()}`}>
            {g.items.map((i) => (
              <li key={i.href}>
                <Link href={i.href} aria-current={here(i.href)} onClick={() => setOpen(null)}>
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div className="hdr-nav" ref={root}>
      <nav className="hdr-desktop" aria-label="Main">
        <button
          ref={guidesButton}
          type="button"
          className={`hdr-link hdr-trigger ${inGuides ? 'is-current' : ''}`}
          aria-expanded={open === 'guides'}
          aria-controls="hdr-guides"
          onClick={() => setOpen(open === 'guides' ? null : 'guides')}
        >
          Guides
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {links.map((l) => (
          <Link key={l.href} className="hdr-link" href={l.href} aria-current={here(l.href)}>
            {l.label}
          </Link>
        ))}
      </nav>

      <Link className="btn hdr-cta" href={checker.href}>
        <span className="hdr-cta-long">{checker.label}</span>
        <span className="hdr-cta-short">Check fees</span>
      </Link>

      <button
        ref={menuButton}
        type="button"
        className="hdr-menu-button"
        aria-expanded={open === 'menu'}
        aria-controls="hdr-menu"
        aria-label={open === 'menu' ? 'Close menu' : 'Open menu'}
        onClick={() => setOpen(open === 'menu' ? null : 'menu')}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          {open === 'menu' ? (
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          ) : (
            <path d="M4 7h16M4 12h16M4 17h16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          )}
        </svg>
      </button>

      {open === 'guides' ? (
        <div className="hdr-panel" id="hdr-guides">
          <div className="wrap">{guideColumns}</div>
        </div>
      ) : null}

      {open === 'menu' ? (
        <div className="hdr-panel hdr-panel-menu" id="hdr-menu">
          <nav className="wrap" aria-label="Menu">
            <Link className="hdr-menu-top" href={checker.href} onClick={() => setOpen(null)}>
              Fee checker
            </Link>
            {links.map((l) => (
              <Link key={l.href} className="hdr-menu-top" href={l.href} aria-current={here(l.href)} onClick={() => setOpen(null)}>
                {l.label}
              </Link>
            ))}
            {guideColumns}
            {/* A full page load: the restore page never runs analytics (components/RestoreLink.tsx). */}
            <a className="hdr-menu-quiet" href={restoreHref} onClick={() => setOpen(null)}>
              Restore a purchase
            </a>
          </nav>
        </div>
      ) : null}
    </div>
  );
}
