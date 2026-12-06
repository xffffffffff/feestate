import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { getPage } from '@/content';
import { illinoisReviewDates, laterPageReviews, REVIEW_STEPS, siteIllinoisReview, type ReviewStep } from '@/content/il/changelog';
import { longDate } from '@/engine/format';
import {
  BRAND,
  ICO_REGISTER_URL,
  ICO_REGISTRATION,
  SELLER_ADDRESS,
  SELLER_NAME,
  SELLER_REGISTRATION,
  SUPPORT_EMAIL,
} from '@/lib/site';
import { shareMetadata } from '@/lib/structuredData';

const description = `Who runs ${BRAND}, how its rental fee rules are checked and updated, what review they have had, and how to report an error.`;

export const metadata: Metadata = {
  title: `About ${BRAND}`,
  description,
  alternates: { canonical: '/about/' },
  ...shareMetadata({ title: `About ${BRAND}`, description, url: '/about/' }),
};

/** The review sentences follow the same records as the methodology page and page bylines. */
const reviewDone = (by: ReviewStep['by']) =>
  REVIEW_STEPS.find((s) => s.by === by && s.state === 'done' && s.date);

export default function About() {
  const attorney = reviewDone('attorney');
  const site = siteIllinoisReview();
  // Written answers before the whole-site review (the whole-site review is named on its own).
  const illinois = illinoisReviewDates().filter((d) => !site || d < site.date!);
  // Reviews of pages published or changed after the whole-site review (named on those pages only).
  const later = site ? laterPageReviews() : [];
  // "November 19 and November 21, 2026": one year, so it is said once.
  const sameYear = illinois.length > 1 && illinois.every((d) => d.slice(0, 4) === illinois[0]!.slice(0, 4));
  const ilDates = illinois
    .map((d, i) => (sameYear && i < illinois.length - 1 ? longDate(d).replace(/, \d{4}$/, '') : longDate(d)))
    .join(illinois.length > 2 ? ', ' : ' and ');
  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <header className="page-head">
          <h1>About {BRAND}</h1>
          <p className="lede">
            {BRAND} turns state rental fee laws into free self-check tools and plain-language guides
            for landlords. Illinois is the first state covered.
          </p>
        </header>
        <article className="prose">
          <h2 id="operator">Who runs this site</h2>
          <p>
            {BRAND} is operated by {SELLER_NAME}. {SELLER_REGISTRATION}. Its registered office is at{' '}
            {SELLER_ADDRESS}. {SELLER_NAME} is registered with the UK Information Commissioner’s Office
            (ICO) as a data controller, registration number {ICO_REGISTRATION} (
            <a href={ICO_REGISTER_URL} rel="noopener noreferrer">
              see the ICO register
            </a>
            ). What the site collects is set out on the <Link href="/privacy/">privacy page</Link>.
          </p>

          <h2 id="checks">How the rules are checked</h2>
          <p>
            Each rule is written from the enacted text and carries its citation. When a rule or its
            wording changes, the rules version and the public changelog change with it. The sources,
            checks and changes are listed on <Link href="/il/methodology/">how we check</Link>.
          </p>

          <h2 id="review">What review the content has had</h2>
          <p>
            {attorney ? (
              <>An attorney not licensed in Illinois reviewed some topics on {longDate(attorney.date!)}. </>
            ) : null}
            {site ? (
              <>
                On {longDate(site.date!)}, an Illinois-licensed attorney reviewed the whole site as
                published that day
                {illinois.length ? <>, after answering written questions on some topics on {ilDates}</> : null}.
                The line at the top of each page gives the date of that review; a page changed after
                it says so there, and a page published after it does not name it.
                {later.map((r) => (
                  <span key={r.date}>
                    {' '}
                    On {longDate(r.date!)}, an Illinois-licensed attorney reviewed pages published or
                    changed after it (
                    {r.pages!.map((slug, i) => (
                      <span key={slug}>
                        {i === 0 ? '' : i === r.pages!.length - 1 ? ' and ' : ', '}
                        <Link href={`/il/${slug}/`}>{getPage('il', slug)?.short ?? slug}</Link>
                      </span>
                    ))}
                    ); those pages give that date.
                  </span>
                ))}
              </>
            ) : illinois.length ? (
              <>
                On {ilDates}, an Illinois-licensed attorney answered written questions on some topics;
                pages with content those reviews covered show the latest date at the top. The rest of
                the site has not been reviewed by an Illinois-licensed attorney.
              </>
            ) : (
              <>Review by an Illinois-licensed attorney has not been done.</>
            )}{' '}
            What each review covered on each page, and every check of the rules against the statute,
            are on <Link href="/il/methodology/#review-by-page">how we check</Link>.
          </p>

          <h2 id="not-advice">What this site is not</h2>
          <p>
            This site gives general information, not legal advice. It is not a law firm, and using it
            does not create an attorney-client relationship. A result here does not mean a lease
            complies with the law.
          </p>

          <h2 id="corrections">Report an error</h2>
          <p>
            If you think something here is wrong, tell us which page and which statement
            {SUPPORT_EMAIL ? (
              <>
                {' '}
                at <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
              </>
            ) : null}
            . Please include the statute or ordinance you are relying on. Corrections to the rules are
            recorded in the <Link href="/il/methodology/#changelog">changelog</Link>.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
