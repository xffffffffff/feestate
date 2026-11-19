import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPage, getPageReviewScope, getPages } from '@/content';
import { longDate } from '@/engine/format';
import { BRAND, PRODUCTS, SITE_URL, STATES } from '@/lib/site';
import { breadcrumbs, jsonLd, organizationRef, productNode, shareMetadata } from '@/lib/structuredData';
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
    ...shareMetadata({
      title: page.title,
      description: page.description,
      url,
      type: page.group === 'product' ? 'website' : 'article',
    }),
  };
}

export default async function ContentRoute({ params }: Props) {
  const { state, slug } = await params;
  const page = getPage(state, slug);
  if (!page) notFound();
  const rs = getRuleset(state);
  const others = getPages(state).filter((p) => p.slug !== slug && p.group !== 'item' && !p.noindex);
  const hideInPrint = page.printToolOnly ? 'no-print' : '';
  const sources =
    page.group === 'product' || page.ownSources
      ? []
      : rs.meta.sources.filter((s) => ['ilcs', 'pa-104-0479-pdf', 'pa-104-0514-pdf'].includes(s.id));

  // Structured data, matching what is visible on the page: the breadcrumb trail shown above the
  // title, an Article for guides, and the Product with its current offer for the pack. No author
  // is shown on the page, so the organisation is named; only the date the page shows is given.
  const pageUrl = `${SITE_URL}/${state}/${slug}/`;
  const crumbs = [
    { name: BRAND, url: `${SITE_URL}/` },
    { name: rs.meta.stateName, url: `${SITE_URL}/${state}/` },
    { name: page.short, url: pageUrl },
  ];
  const graph: Record<string, unknown>[] = [breadcrumbs(crumbs)];
  if (page.group !== 'product') {
    graph.push({
      '@type': 'Article',
      headline: page.h1,
      description: page.description,
      dateModified: page.updated,
      inLanguage: 'en-US',
      mainEntityOfPage: pageUrl,
      author: organizationRef,
      publisher: organizationRef,
    });
  } else if (slug === PRODUCTS.pack.path) {
    const product = productNode('pack', page.description, pageUrl);
    if (product) graph.push(product);
  }

  return (
    <div className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(graph) }} />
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
          Updated {longDate(page.updated)} · {getPageReviewScope(state, slug) ?? 'review status not recorded'} · rules version{' '}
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
          {sources.length ? (
            <section className="no-print">
              <h2 id="sources">Sources</h2>
              <ul>
                {sources.map((s) => (
                  <li key={s.id}>
                    <a href={s.url} rel="noopener noreferrer">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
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
