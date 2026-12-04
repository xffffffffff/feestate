import type { Metadata } from 'next';
import Link from 'next/link';
import { DocBlocks } from '@/components/DocBlocks';
import { AlertsLink } from '@/components/FormLinks';
import { CheckerDemo, type CheckerDemoText } from '@/components/CheckerDemo';
import { firstPageExcerpt } from '@/content/il/home-media';
// Sizes of the screenshots, written by scripts/capture-home-media.mjs.
import media from '@/content/il/home-media.json';
import { HEADLINE, STATUS_SHORT } from '@/engine';
import { ilRuleset as rs } from '@/rules/il';
import { Price, PromoNote } from '@/components/Price';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { VideoFigure } from '@/components/VideoFigure';
import { IL_KEY_FACTS, localLimitsAt } from '@/content/il/facts';
import { Cite } from '@/content/il/pages-law';
import { IL_FAQS } from '@/content/il/pages-ref';
import { sampleResult, shortCite } from '@/content/il/pages-sample';
import { INTRO_VIDEO, INTRO_VIDEO_CAPTION } from '@/content/il/video';
import { frequencyLabel, longDate, money, STATUS_LABEL } from '@/engine/format';
import { PACK_INCLUDES } from '@/lib/products';
import { BRAND, PRODUCTS, SELLER_NAME, SITE_URL } from '@/lib/site';
import { jsonLd, shareMetadata, siteGraph, videoNode } from '@/lib/structuredData';

const title = `${BRAND} | Rental fee checks and disclosure documents`;
const description =
  'See how FeeState helps Illinois landlords check rental fees, read a sample report and turn a fee list into disclosure documents.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  ...shareMetadata({ title, description, url: '/' }),
};

const CHECKER = '/il/#checker';

const TOOLS = [
  { href: CHECKER, name: 'Fee checker', text: 'List each fee and what it pays for. Get a result, the next step and the statute section behind it.' },
  { href: '/il/first-page-disclosure/', name: 'First-page disclosure', text: 'Build a printable fee disclosure. The guide explains where it goes after the Safer Homes summary.' },
  { href: '/il/listing-disclosure/', name: 'Listing check', text: 'Paste your rental ad to see whether the fees and the utilities statement are there.' },
  { href: '/il/compliance-checklist/', name: 'Printable checklist', text: 'A printable checklist for residential leases entered into after January 1, 2027, including new agreements made at renewal.' },
  { href: '/il/sample-report/', name: 'Sample report', text: 'Three worked examples with every result and the section it comes from.' },
  { href: '/il/banned-fees/', name: 'Prohibited fees', text: 'The $50 application fee cap and the ten prohibited fees, each with its own page.' },
];

const PRINCIPLES = [
  {
    name: 'Built from the enacted text',
    text: 'Rules follow 765 ILCS 705/35 as enacted, not the early drafts many articles still describe.',
  },
  {
    name: 'What a fee pays for decides',
    text: 'The statute does not let a landlord rename a fee to avoid it, so the checker asks what each charge covers.',
  },
  {
    name: 'Sources and changes are public',
    text: 'Every rule names its subsection, and each change to the rules is logged with its date.',
    link: { href: '/il/methodology/', label: 'How we check' },
  },
  {
    name: 'General information, not legal advice',
    text: `${BRAND} is operated by ${SELLER_NAME}. It is not a law firm, and a result covers the fees you list, not the whole lease.`,
    link: { href: '/about/', label: `About ${BRAND}` },
  },
];

const FAQ_IDS = ['late-fee-cap', 'move-in-fee', 'renewal-fee', 'exempt', 'reusable-screening-report'];

/** The words in the animated demo, taken from the checker's own data so they match the tool. */
function demoText(sample: ReturnType<typeof sampleResult>): CheckerDemoText {
  const purposes = rs.purposes.slice(0, 5);
  const renewal = rs.purposes.find((p) => p.id === sample.input.purpose)!;
  const freq = frequencyLabel(sample.input.frequency);
  return {
    fee: sample.input.name,
    amount: money(sample.input.amount ?? 0),
    frequency: freq.charAt(0).toUpperCase() + freq.slice(1),
    purposes: purposes.map((p) => p.label.replace(/\s*\(.*\)\s*$/, '')),
    chosen: purposes.findIndex((p) => p.id === renewal.id),
    question: renewal.question ?? 'What does this charge cover?',
    options: renewal.options.map((o) => o.label),
    before: { badge: STATUS_SHORT.unknown, headline: HEADLINE.unknown },
    after: {
      badge: STATUS_SHORT[sample.result.status],
      headline: sample.result.headline,
      cite: shortCite(sample.result.citations[0] ?? ''),
    },
  };
}

export default function Home() {
  const sample = sampleResult('illinois', 'renewal');
  const local = localLimitsAt(1500);
  const faqs = FAQ_IDS.map((id) => IL_FAQS.find((f) => f.id === id)!);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLd([...siteGraph(), videoNode(INTRO_VIDEO, `${SITE_URL}/`)]) }}
      />
      <SiteHeader />
      <main className="wrap home">
        {/* 1. What the product does, and one real result from the engine */}
        <section className="home-hero">
          <div>
            <span className="eyebrow">For Illinois landlords</span>
            <h1>Check the fees in your next lease.</h1>
            {/* The date the reader is here for, next to the button: same wording as the law pages. */}
            <p className="home-date">
              New fee rules for lease agreements entered into after {longDate(rs.meta.statute.effectiveDate)}.
            </p>
            <p className="lede">
              Tell {BRAND} what each fee pays for and see the rule behind the result. The check is free,
              and your fee list stays in your browser.
            </p>
            <div className="btn-row">
              <Link className="btn" href={CHECKER}>
                Check my fees
              </Link>
              <Link className="btn secondary" href="/il/sample-report/">
                See a sample report
              </Link>
            </div>
            <ul className="trust">
              <li>Free, no account</li>
              <li>Your fee list stays in your browser</li>
              <li>Every result cites the statute</li>
            </ul>
          </div>

          <aside className="home-sample" aria-labelledby="home-sample-title">
            <p className="home-sample-tag" id="home-sample-title">
              Fictional example
            </p>
            <p className="home-sample-context">
              The owner does not live in the building. The rental is in Illinois, outside Chicago and
              Cook County, and the lease is entered into after January 1, 2027.
            </p>
            <div className="home-sample-fee">
              <strong>{sample.input.name}</strong>
              <span>
                {money(sample.input.amount ?? 0)}
                {sample.input.frequency ? ` · ${frequencyLabel(sample.input.frequency)}` : ''}
              </span>
            </div>
            <p className="home-sample-purpose">
              <span>What it pays for</span> {sample.purposeLabel}
            </p>
            <p>
              <span className={`badge ${sample.result.status}`}>{STATUS_LABEL[sample.result.status]}</span>
            </p>
            <p>{sample.result.explanation}</p>
            {sample.result.actions[0] ? (
              <p>
                <strong>Next step:</strong> {sample.result.actions[0]}
              </p>
            ) : null}
            <p className="home-sample-cites">
              {sample.result.citations.map((c) => (
                <span key={c}>
                  <Cite>{shortCite(c)}</Cite>{' '}
                </span>
              ))}
            </p>
            <Link href="/il/sample-report/#illinois">See the full sample report</Link>
          </aside>
        </section>

        {/* 2. Which leases the law reaches */}
        <section className="home-section" aria-labelledby="home-law">
          <h2 id="home-law">What the Illinois law changes</h2>
          <p className="home-section-lede">
            Illinois is the first state {BRAND} covers. More are added as fee laws are enacted and the
            rules can be checked against the enacted text.
          </p>
          <ul className="home-facts">
            {IL_KEY_FACTS.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <p>
            <Link href="/il/hb-3564/">HB 3564 explained</Link> ·{' '}
            <Link href="/il/">Illinois rules and tools</Link>
          </p>
        </section>

        {/* The overview video: the law and one fee checked, in 100 seconds */}
        <section className="home-section" aria-labelledby="home-video">
          <h2 id="home-video">Watch the 100-second overview</h2>
          <VideoFigure video={INTRO_VIDEO} caption={INTRO_VIDEO_CAPTION} wide />
        </section>

        {/* 3. How a check works */}
        <section className="home-section" aria-labelledby="home-how">
          <h2 id="home-how">How a check works</h2>
          <div className="home-how">
            <div>
              <ol className="flow home-flow">
                <li>
                  <strong>Property and lease</strong>
                  The location, the owner-occupied exemption and when the lease is entered into
                  decide whether the law applies.
                </li>
                <li>
                  <strong>Fees and what they pay for</strong>
                  A name alone cannot classify a fee. The checker asks what each fee covers and flags
                  a mismatch for you to confirm.
                </li>
                <li>
                  <strong>Fix-it report</strong>
                  Each fee gets one of five results, the statute section behind it and what to change.
                </li>
              </ol>
              <p>
                <Link href="/il/methodology/">See how {BRAND} checks the rules</Link>
              </p>
            </div>
            <figure className="home-figure">
              <CheckerDemo
                text={demoText(sample)}
                label="Fictional example. A cursor chooses what a $150 lease renewal fee pays for: Lease renewal or changes to the lease, then Renewing the lease. The result changes from Unclear to Prohibited, citing §35(c)(3)."
              />
              <figcaption>
                Fictional example. The fee stays “Unclear” until you say what it pays for. Choose
                “Renewing the lease” and it becomes “Prohibited”, with the section it comes from.
              </figcaption>
            </figure>
          </div>
        </section>

        {/* 4. Free tools and guides */}
        <section className="home-section" aria-labelledby="home-tools">
          <h2 id="home-tools">Free tools and guides</h2>
          <ul className="link-cards">
            {TOOLS.map((t) => (
              <li key={t.href}>
                <Link href={t.href}>
                  <strong>{t.name}</strong>
                  <span>{t.text}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {/* 5. Local rules on top of the state law */}
        <section className="home-section" aria-labelledby="home-local">
          <h2 id="home-local">Chicago and suburban Cook County</h2>
          <p className="home-section-lede">
            Local ordinances add their own limits on top of the state law. The checker includes their
            late fee and deposit rules.
          </p>
          <ul className="link-cards home-local">
            <li>
              <Link href="/il/chicago-rlto/">
                <strong>Chicago RLTO</strong>
                <span>
                  For a covered Chicago rental at {money(local.rent)} a month, the late fee is capped at{' '}
                  {money(local.chicagoLateFee)} a month. Section 5-12-080 governs how deposits are held
                  and returned.
                </span>
              </Link>
            </li>
            <li>
              <Link href="/il/cook-county-rtlo/">
                <strong>Cook County RTLO</strong>
                <span>
                  For a covered suburban Cook County rental at {money(local.rent)} a month, the late fee
                  is capped at {money(local.cookLateFee)} a month
                  {local.cookDepositCap !== null
                    ? `, and the deposit at ${money(local.cookDepositCap)} (${local.cookDepositMonths} months’ rent)`
                    : ''}
                  .
                </span>
              </Link>
            </li>
          </ul>
        </section>

        {/* 6. What is free and what is paid */}
        <section className="home-section" aria-labelledby="home-pricing">
          <h2 id="home-pricing">Free to check. Pay once for Word documents.</h2>
          <div className="home-plans">
            <div className="home-plan">
              <h3>Free</h3>
              <p className="home-plan-price">$0</p>
              <ul>
                <li>Fee checker and fix-it report</li>
                <li>First-page fee disclosure to print or save as a PDF</li>
                <li>Listing check, printable checklist and guides</li>
              </ul>
              <figure className="home-figure">
                <div className="paper doc has-mark home-doc" data-mark="EXAMPLE">
                  <DocBlocks blocks={firstPageExcerpt()} />
                </div>
                <figcaption>
                  Fictional example. Part of a printable first-page disclosure: the recurring fees and
                  whether the rent includes utilities.
                </figcaption>
              </figure>
              <div className="btn-row">
                <Link className="btn" href={CHECKER}>
                  Check my fees
                </Link>
              </div>
            </div>
            <div className="home-plan">
              <h3>{PRODUCTS.pack.name}</h3>
              <p className="home-plan-price">
                <Price product="pack" /> <small>one-time</small>
              </p>
              <PromoNote product="pack" />
              <ul>
                {PACK_INCLUDES.map((i) => (
                  <li key={i}>{i}</li>
                ))}
              </ul>
              <figure className="home-figure">
                <picture>
                  <source
                    media="(max-width: 640px)"
                    srcSet={media.addendumMobile.src}
                    width={media.addendumMobile.width}
                    height={media.addendumMobile.height}
                  />
                  <img
                    className="home-shot"
                    src={media.addendum.src}
                    width={media.addendum.width}
                    height={media.addendum.height}
                    alt="Fictional example. The top of a fee addendum to a residential lease, listing each non-optional fee with its amount and when it is charged."
                    loading="lazy"
                    decoding="async"
                  />
                </picture>
                <figcaption>
                  Fictional example. The top of the fee addendum, as previewed before you download it
                  as an editable Word file.
                </figcaption>
              </figure>
              <div className="btn-row">
                <Link className="btn secondary" href={`/il/${PRODUCTS.pack.path}/`}>
                  View the {PRODUCTS.pack.name}
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 7. Why the results can be trusted, without testimonials we do not have */}
        <section className="home-section" aria-labelledby="home-accuracy">
          <h2 id="home-accuracy">How {BRAND} stays accurate</h2>
          <ul className="home-principles">
            {PRINCIPLES.map((p) => (
              <li key={p.name}>
                <strong>{p.name}</strong>
                {p.text}
                {p.link ? (
                  <>
                    {' '}
                    <Link href={p.link.href}>{p.link.label}</Link>
                  </>
                ) : null}
              </li>
            ))}
          </ul>
        </section>

        {/* 8. A few answers from the FAQ */}
        <section className="home-section" aria-labelledby="home-faq">
          <h2 id="home-faq">Questions landlords ask</h2>
          <div className="home-faq">
            {faqs.map((f) => (
              <details key={f.id}>
                <summary>
                  <span>{f.q}</span>
                  <span className="home-faq-icon" aria-hidden="true" />
                </summary>
                <p>
                  <strong>{f.short}</strong> {f.a}
                </p>
              </details>
            ))}
          </div>
          <p>
            <Link href="/il/faq/">All questions</Link>
          </p>
        </section>

        {/* 9. Back to the checker */}
        <section className="home-section home-cta" aria-labelledby="home-start">
          <h2 id="home-start">Start with one fee.</h2>
          <p>
            Have your fee list handy? Choose the property location and lease timing, then enter your
            first fee. No account needed.
          </p>
          <div className="btn-row">
            <Link className="btn" href={CHECKER}>
              Check my fees
            </Link>
            <AlertsLink />
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
