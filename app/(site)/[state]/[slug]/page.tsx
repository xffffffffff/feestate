import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPage, getPages, pageBylineText, pageLastModified } from '@/content';
import { longDate } from '@/engine/format';
import { BRAND, PRODUCTS, SITE_LAUNCHED, SITE_URL, STATES } from '@/lib/site';
import { SHARE_IMAGE_URL, breadcrumbs, jsonLd, legislationNode, organizationRef, pageTitle, productNode, shareMetadata, videoNode } from '@/lib/structuredData';
import { getRuleset } from '@/rules';
import { checkerHref } from '@/lib/checkerPrefill';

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
    title: pageTitle(page.title),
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
  // is shown on the page, so the organisation is named; datePublished is the one the byline shows,
  // dateModified the page's last content change (also the sitemap lastmod).
  // `about` names the state fee section shown in the header, plus any local law the page covers.
  const published = page.published ?? SITE_LAUNCHED;
  const statuteUrl = rs.meta.sources.find((s) => s.id === 'ilcs')?.url ?? null;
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
      datePublished: published,
      dateModified: pageLastModified(state, page),
      image: SHARE_IMAGE_URL,
      about: [
        legislationNode(rs.meta.statute.citation, rs.meta.statute.citation, statuteUrl, rs.meta.stateName),
        ...(page.aboutLaws ?? []).map((l) => legislationNode(l.name, l.identifier, l.url, l.jurisdiction)),
      ],
      inLanguage: 'en-US',
      mainEntityOfPage: pageUrl,
      author: organizationRef,
      publisher: organizationRef,
    });
    // The video the page shows, with its chapters.
    if (page.video) graph.push(videoNode(page.video, pageUrl));
    if (page.faqs?.length) {
      // The questions and answers shown on the page, word for word.
      graph.push({
        '@type': 'FAQPage',
        mainEntity: page.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
      });
    }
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
        {page.Lead ? (
          <div className="page-lead no-print">
            <page.Lead />
          </div>
        ) : null}
        {/* Publication date, the state-licensed attorney's review of this page, and the link to what
            each review covered (methodology #review-by-page). */}
        <p className="byline">
          {pageBylineText(state, page)} · <Link href={`/${state}/methodology/#review-by-page`}>how we check</Link>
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
            <Link className="btn" href={checkerHref(state, slug)}>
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
