import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { REVIEW_STEPS, type ReviewStep } from '@/content/il/changelog';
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
  const illinois = reviewDone('attorney_il');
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
            The rules have been checked against the statute with AI assistance.
            {attorney ? (
              <> An attorney not licensed in Illinois reviewed some topics on {longDate(attorney.date!)}.</>
            ) : null}
            {illinois ? (
              <>
                {' '}
                On {longDate(illinois.date!)}, an Illinois-licensed attorney answered written questions
                on some topics. The line at the top of each page says which review covered what on
                that page. The rest of the site has not been reviewed by an Illinois-licensed attorney.
              </>
            ) : (
              <>
                {attorney ? ' Each page says whether that review covered it.' : null} Review by an
                Illinois-licensed attorney has not been done.
              </>
            )}{' '}
            The full list of checks is on <Link href="/il/methodology/#status">how we check</Link>.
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
