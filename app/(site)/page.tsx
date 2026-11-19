import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { IL_KEY_FACTS } from '@/content/il/facts';
import { BRAND, STATES } from '@/lib/site';
import { jsonLd, shareMetadata, siteGraph } from '@/lib/structuredData';

const title = `${BRAND} — landlord fee rules, state by state`;
const description =
  'Free self-check tools for landlords: check every rental fee against your state’s fee law. Your fee list stays in your browser.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: '/' },
  ...shareMetadata({ title, description, url: '/' }),
};

export default function Home() {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(siteGraph()) }} />
      <SiteHeader />
      <main className="wrap">
        <section className="hero">
          <span className="eyebrow">Landlord fee rules, state by state</span>
          <h1>Check your rental fees against the law that applies to them.</h1>
          <p className="lede">
            States are rewriting what landlords may charge and how fees must be disclosed. {BRAND}{' '}
            turns each statute into a fee-by-fee check with the citation behind every result. Free,
            and your fee list stays in your browser.
          </p>
          {/* One state today: send visitors straight to its checker. */}
          {STATES.filter((s) => s.live).map((s) => (
            <div className="btn-row" key={s.slug} style={{ marginTop: 18 }}>
              <Link className="btn" href={`/${s.slug}/#checker`}>
                Check {s.name} rental fees
              </Link>
              <span className="hint">Free. Your fee list stays in your browser.</span>
            </div>
          ))}
        </section>

        <h2 style={{ marginTop: 8 }}>Choose a state</h2>
        <ul className="link-cards">
          {STATES.filter((s) => s.live).map((s) => (
            <li key={s.slug}>
              <Link href={`/${s.slug}/`}>
                <strong>{s.name}</strong>
                <span>{s.description}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="muted small" style={{ marginTop: 16 }}>
          Illinois is the first state covered. More are added as fee laws are enacted and we can
          check the rules against the enacted text.
        </p>

        <section className="prose">
          <h2>Illinois at a glance</h2>
          <ul>
            {IL_KEY_FACTS.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
          <p>
            Read <Link href="/il/hb-3564/">HB 3564 explained</Link> or the{' '}
            <Link href="/il/banned-fees/">full list of prohibited fees</Link>.
          </p>
        </section>

        <h2>How a check works</h2>
        <ol className="flow">
          <li>
            <strong>Tell us about the property and the lease</strong>
            Location, exemption, and when the lease is signed decide whether the law applies at all.
          </li>
          <li>
            <strong>List each fee and what it pays for</strong>
            A fee’s name never decides the result. The same name can be fine or prohibited depending
            on what the fee covers.
          </li>
          <li>
            <strong>Get a fix-it report</strong>
            Each fee gets one of five results, the statute section behind it, and what to change.
            There is no “compliant” stamp, because a fee list is not a whole lease.
          </li>
        </ol>
      </main>
      <SiteFooter />
    </>
  );
}
