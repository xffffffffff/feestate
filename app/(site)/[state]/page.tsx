import type { Metadata } from 'next';
import Link from 'next/link';
import { Checker } from '@/components/checker/Checker';
import { EffectiveStatus } from '@/components/EffectiveStatus';
import { IfPortfolioVisible } from '@/components/IfPortfolioVisible';
import { getPages } from '@/content';
import { longDate, STATUS_LABEL } from '@/engine/format';
import { STATUS_ORDER, type Status } from '@/engine/types';
import { BRAND, getState, SITE_URL } from '@/lib/site';
import { breadcrumbs, jsonLd, organizationRef, shareMetadata } from '@/lib/structuredData';
import { getRuleset } from '@/rules';

type Props = { params: Promise<{ state: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { state } = await params;
  const info = getState(state);
  return {
    title: { absolute: `${info.title} · FeeState` },
    description: info.description,
    alternates: { canonical: `/${state}/` },
    ...shareMetadata({ title: info.title, description: info.description, url: `/${state}/` }),
  };
}

const LEGEND: Record<Status, string> = {
  prohibited:
    'You confirmed what the fee pays for, and it falls under one of the ten prohibited fees in (c)(2)–(11); or it is an application fee above $50 for which the (c)(1) background-check exception does not apply.',
  conditional:
    'Over a limit unless conditions are met: an application fee above $50, a late fee or deposit above a local cap, or charges that are within a limit one by one but over it together.',
  disclose: 'Not prohibited, but something is still to do: put it on the first page and in the listing, or complete a local step.',
  unknown: 'The purpose is vague, a key fact is missing, or a local rule we do not cover is in play.',
  clear: 'Only for the rules this tool checks. It never means the whole lease complies.',
};

export default async function StateHome({ params }: Props) {
  const { state } = await params;
  const info = getState(state);
  const rs = getRuleset(state);
  const pages = getPages(state).filter((p) => p.group !== 'item' && p.group !== 'product');
  const products = getPages(state).filter((p) => p.group === 'product');
  // The single-fee pages are left out of the link cards and the footer; they are listed here instead.
  const items = getPages(state).filter((p) => p.group === 'item' && !p.noindex);
  const eff = longDate(rs.meta.statute.effectiveDate);
  const pageUrl = `${SITE_URL}/${state}/`;
  const graph = [
    breadcrumbs([
      { name: BRAND, url: `${SITE_URL}/` },
      { name: info.name, url: pageUrl },
    ]),
    {
      '@type': 'WebApplication',
      name: `${info.name} rental fee checker`,
      description: info.description,
      url: pageUrl,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any web browser',
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: organizationRef,
    },
  ];

  return (
    <div className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(graph) }} />
      <section className="hero">
        <span className="eyebrow">
          {rs.meta.statute.bill} · {rs.meta.statute.citation} · effective {eff}
        </span>{' '}
        <EffectiveStatus date={rs.meta.statute.effectiveDate} />
        <h1>{info.name} landlords: check every fee against the 2027 rental fee law.</h1>
        <p className="lede">
          Lease agreements entered into after {eff} have to follow new rules on what you can charge and where
          each fee must be disclosed. List your fees, say what each one pays for, and get a fix-it
          report with the statute section behind every result.
        </p>
        <ul className="trust">
          <li>Free, no account</li>
          <li>Your fee list stays in your browser</li>
          <li>Built from the enacted text, not the early drafts</li>
          <li>Chicago and Cook County late fee and deposit limits included</li>
        </ul>
        <p className="small muted" style={{ marginTop: 10 }}>
          Lease already signed, or a tenant has questioned a fee?{' '}
          <Link href={`/${state}/faq/#tenant-questioned-fee`}>What to check first</Link> ·{' '}
          <Link href={`/${state}/faq/#existing-leases`}>Leases signed before the law applies</Link>
        </p>
      </section>

      <Checker slug={state} />

      <section className="prose" style={{ marginTop: 56 }}>
        <h2>What the five results mean</h2>
        <ul className="legend-list">
          {STATUS_ORDER.map((s) => (
            <li key={s}>
              <span>
                <span className={`badge ${s}`}>{STATUS_LABEL[s]}</span>
              </span>
              <span>{LEGEND[s]}</span>
            </li>
          ))}
        </ul>

        <h2>Why the tool asks what each fee pays for</h2>
        <p>
          The statute says a landlord may not rename a fee to get around it. What a fee actually
          covers decides the result. So an “administrative fee” is not automatically prohibited, and
          a fee with an innocent name is not automatically fine. The checker uses the name only to
          suggest which question to ask next.
        </p>

        {items.length ? (
          <>
            <h2>When {info.name} law prohibits each fee</h2>
            <ul className="item-links">
              {items.map((p) => (
                <li key={p.slug}>
                  <Link href={`/${state}/${p.slug}/`}>{p.short}</Link>
                </li>
              ))}
            </ul>
          </>
        ) : null}

        <h2>What this law does not do</h2>
        <p>
          A lot of published guidance still describes provisions from earlier drafts that did not
          make it into the enacted text. As enacted, this law sets no statewide late fee cap and no
          grace period, does not ban or cap move-in fees, does not cap security deposits, and does
          not stop a landlord from charging a deposit and a move-in fee together. The application
          fee cap is $50, not $20. See the <Link href={`/${state}/faq/`}>FAQ</Link> for each one.
        </p>
      </section>

      <section style={{ marginTop: 40 }}>
        <h2>Word documents from your fee list</h2>
        <ul className="link-cards">
          {products.map((p) => {
            const card = (
              <li key={p.slug}>
                <Link href={`/${state}/${p.slug}/`}>
                  <strong>{p.short}</strong>
                  <span>{p.description}</span>
                </Link>
              </li>
            );
            // A product that is not live appears only while the admin console shows it.
            return p.noindex ? <IfPortfolioVisible key={p.slug}>{card}</IfPortfolioVisible> : card;
          })}
        </ul>
      </section>

      <section style={{ marginTop: 40 }}>
        <h2>Lease already signed, or a tenant has questioned a fee?</h2>
        <ul className="link-cards">
          <li>
            <Link href={`/${state}/faq/#tenant-questioned-fee`}>
              <strong>A tenant says a fee is not allowed</strong>
              <span>What to check first: when the lease was entered into, what the fee pays for, and what is on the first page.</span>
            </Link>
          </li>
          <li>
            <Link href={`/${state}/faq/#existing-leases`}>
              <strong>Leases signed before the law applies</strong>
              <span>Which leases the section reaches, and what changes at renewal.</span>
            </Link>
          </li>
        </ul>
      </section>

      <section style={{ marginTop: 40 }}>
        <h2>Read the rules</h2>
        <ul className="link-cards">
          {pages.map((p) => (
            <li key={p.slug}>
              <Link href={`/${state}/${p.slug}/`}>
                <strong>{p.short}</strong>
                <span>{p.description}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
