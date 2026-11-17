import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPage, getPages, getReviewScope } from '@/content';
import { longDate } from '@/engine/format';
import { BRAND, SITE_URL, STATES } from '@/lib/site';
import { getRuleset } from '@/rules';

type Props = { params: Promise<{ state: string; slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return STATES.filter((s) => s.live).flatMap((s) =>
    getPages(s.slug).map((p) => ({ state: s.slug, slug: p.slug })),
  );
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { state, slug } = await params;
  const page = getPage(state, slug);
  if (!page) return {};
  const url = `/${state}/${slug}/`;
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: url },
    ...(page.noindex ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title: page.title, description: page.description, url, type: 'article' },
  };
}

export default async function ContentRoute({ params }: Props) {
  const { state, slug } = await params;
  const page = getPage(state, slug);
  if (!page) notFound();
  const rs = getRuleset(state);
  const others = getPages(state).filter((p) => p.slug !== slug && p.group !== 'item' && !p.noindex);
  const hideInPrint = page.printToolOnly ? 'no-print' : '';

  // Structured data, matching what is visible on the page: the breadcrumb trail shown above the
  // title, and (for guides, not the paid tool pages) an Article. No author is shown on the page,
  // so the organisation is named; only the date the page shows ("Updated") is given.
  const pageUrl = `${SITE_URL}/${state}/${slug}/`;
  const crumbs = [
    { name: BRAND, url: `${SITE_URL}/` },
    { name: rs.meta.stateName, url: `${SITE_URL}/${state}/` },
    { name: page.short, url: pageUrl },
  ];
  const org = { '@type': 'Organization', name: BRAND, url: `${SITE_URL}/` };
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map((c, i) => ({ '@type': 'ListItem', position: i + 1, name: c.name, item: c.url })),
    },
  ];
  if (page.group !== 'product') {
    graph.push({
      '@type': 'Article',
      headline: page.h1,
      description: page.description,
      dateModified: page.updated,
      inLanguage: 'en-US',
      mainEntityOfPage: pageUrl,
      author: org,
      publisher: org,
    });
  }
  const jsonLd = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');

  return (
    <div className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <nav className={`crumbs ${hideInPrint}`} aria-label="Breadcrumb">
        <ol>
          {crumbs.map((c, i) =>
            i < crumbs.length - 1 ? (
              <li key={c.url}>
                <Link href={c.url.replace(SITE_URL, '') || '/'}>{c.name}</Link>
              </li>
            ) : (
              <li key={c.url} aria-current="page">
                {c.name}
              </li>
            ),
          )}
        </ol>
      </nav>
      <header className={`page-head ${hideInPrint}`}>
        <span className="eyebrow">
          {rs.meta.stateName} · {rs.meta.statute.citation}
        </span>
        <h1>{page.h1}</h1>
        <p className="lede">{page.lede}</p>
        <p className="byline">
          Updated {longDate(page.updated)} · {getReviewScope(state) ?? 'review status not recorded'} · rules version{' '}
          {rs.meta.version} ·{' '}
          <Link href={`/${state}/methodology/`}>how we check</Link>
        </p>
      </header>

      {page.Tool ? (
        <section style={{ margin: '8px 0 40px' }}>
          <page.Tool />
        </section>
      ) : null}

      <div className={`layout-2 ${hideInPrint}`}>
        <article className="prose">
          <page.Body />
          <div className="panel" style={{ marginTop: 32 }}>
            <strong>General information, not legal advice</strong>
            This page summarizes Illinois §35 and, where stated, selected Chicago RLTO or Cook County
            RTLO provisions. It does not assess every applicable law or replace advice about your
            lease.
          </div>
        </article>
        <aside className="aside no-print">
          <div className="card">
            <h3>Check your fees</h3>
            <p className="small muted">List each fee, say what it pays for, and get a fix-it report.</p>
            <Link className="btn" href={`/${state}/#checker`}>
              Open the fee checker
            </Link>
          </div>
          <div className="card">
            <h3>More on this law</h3>
            <ul>
              {others.map((p) => (
                <li key={p.slug}>
                  <Link href={`/${state}/${p.slug}/`}>{p.short}</Link>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
