import type { Metadata } from 'next';
import Link from 'next/link';
import { RestoreLink } from '@/components/RestoreLink';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { shareMetadata } from '@/lib/structuredData';
import { BRAND, LIVE_PRODUCT_NAMES, PRODUCTS, SELLER_ADDRESS, SELLER_NAME, SELLER_REGISTRATION, SUPPORT_EMAIL } from '@/lib/site';

const description = `Terms for buying the ${LIVE_PRODUCT_NAMES} from ${BRAND}: one-time payment, immediate access, refunds, and what the tools are and are not.`;

export const metadata: Metadata = {
  title: 'Terms of sale',
  description,
  alternates: { canonical: '/terms/' },
  ...shareMetadata({ title: 'Terms of sale', description, url: '/terms/' }),
};

const UPDATED = 'November 18, 2026';

export default function Terms() {
  const contact = SUPPORT_EMAIL ? (
    <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
  ) : (
    'the contact address shown on your receipt'
  );
  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <header className="page-head">
          <h1>Terms of sale</h1>
          <p className="lede">
            These terms apply when you buy the {LIVE_PRODUCT_NAMES}. The free tools on this site
            need no purchase and are not covered by them.
          </p>
          <p className="byline">Last updated {UPDATED}</p>
        </header>
        <article className="prose">
          <h2 id="seller">1. Who you are buying from</h2>
          <p>
            {BRAND} is operated by {SELLER_NAME}. {SELLER_REGISTRATION}. Its registered office is at{' '}
            {SELLER_ADDRESS}. “We” and “us” mean {SELLER_NAME}. You can reach us at {contact}.
          </p>

          <h2 id="what">2. What you are buying</h2>
          <ul>
            <li>
              <strong>{PRODUCTS.pack.name}</strong>: tools that turn your fee list into Word documents — a first-page fee
              disclosure, a lease fee addendum, disclosure wording, and local key-point cards.
            </li>
            <li>
              <strong>{PRODUCTS.portfolio.name}</strong> (when it is offered): a workspace for checking the fee lists of several
              properties, with a summary, to-do tracking and exports.
            </li>
          </ul>
          <p>
            Each is a <strong>one-time purchase</strong>. There is no subscription and nothing renews. The price shown at checkout,
            in US dollars, is the total we charge; we do not add tax at checkout. Your bank or card issuer may apply its own
            currency or foreign-transaction charges.
          </p>

          <h2 id="access">3. Access</h2>
          <ul>
            <li>Access starts as soon as your payment succeeds, in the browser you paid in.</li>
            <li>
              There are no accounts. To use your purchase in another browser or on another device, go to{' '}
              <RestoreLink>Restore a purchase</RestoreLink> and enter the email address you gave at checkout. We send a one-time
              link to that address. If you mistype your email at checkout we may not be able to restore your purchase elsewhere.
            </li>
            <li>The tools run in your browser. Your fee list and the documents you create are not sent to us.</li>
          </ul>

          <h2 id="licence">4. What you may do with it</h2>
          <p>
            Your purchase is for you or your business, for properties you own or manage. Documents you create are yours to use,
            edit and share with your tenants, staff and advisers. You may not resell access, share your access link or email-based
            access with other people or businesses, or copy the tools themselves.
          </p>

          <h2 id="advice">5. Not legal advice</h2>
          <p>
            The tools and templates are general information for self-checking rental fees. They are not legal advice, they do not
            review your lease as a whole, and using them does not mean a lease or a listing complies with the law. Laws and local
            ordinances change, and some questions are unsettled; the site says so where we know of one. For advice about your own
            situation, talk to an attorney licensed in the state concerned.
          </p>

          <h2 id="updates">6. Updates and availability</h2>
          <p>
            Your purchase includes the updates we make to the product you bought, for example when the rules change, at no extra
            charge, for as long as we offer that product. Documents you have already downloaded do not change; create them again to
            get an update. A new product, or tools for another state, may be sold separately.
          </p>
          <p>
            We work to keep the rules current and record changes on the methodology page. We do not promise that the tools will be
            updated on any schedule or kept available for any set period.
          </p>

          <h2 id="refunds">7. Refunds</h2>
          <p>
            Because access starts immediately, <strong>purchases are not refundable</strong>, with two exceptions. We will refund
            you if:
          </p>
          <ul>
            <li>you were charged more than once for the same purchase; or</li>
            <li>
              the tools could not be used at all because of a fault on our side, and we could not put it right in a reasonable time
              after you told us.
            </li>
          </ul>
          <p>
            Contact us at {contact} within 30 days of the purchase and include the email address you paid with. When a purchase is
            refunded, or a payment is reversed by your bank or card issuer, access to it ends.
          </p>

          <h2 id="consumers">8. If you buy as a consumer</h2>
          <p>
            By completing checkout you ask us to give you access straight away, and you acknowledge that any right to cancel a
            distance purchase within a cooling-off period ends once access has started. Rights you have by law if digital content
            is faulty or not as described are not affected by these terms.
          </p>

          <h2 id="liability">9. Our responsibility to you</h2>
          <p>
            To the extent the law allows, we are not responsible for indirect or consequential losses, or for fines, damages,
            legal fees or other costs arising from a lease, a listing or a dispute with a tenant. Our total liability in connection
            with a purchase is limited to the amount you paid for it. Nothing in these terms limits liability that cannot be
            limited by law.
          </p>

          <h2 id="privacy">10. Your data</h2>
          <p>
            What we collect when you buy, and what we do not, is set out in the <Link href="/privacy/">Privacy Policy</Link>.
          </p>

          <h2 id="changes">11. Changes to these terms</h2>
          <p>
            We may change these terms for future purchases. The terms that apply to your purchase are the ones shown here on the day
            you bought.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
