import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { ALERTS_URL, ANALYTICS_SRC, BRAND, FEEDBACK_URL, onSale, PRODUCTS, WAITLIST_URL } from '@/lib/site';

export const metadata: Metadata = {
  title: 'Privacy',
  description: `What ${BRAND} does and does not collect: your fee list and pasted text are processed in your browser by default.`,
  alternates: { canonical: '/privacy/' },
};

export default function Privacy() {
  return (
    <>
      <SiteHeader />
      <main className="wrap">
        <header className="page-head">
          <h1>Privacy</h1>
          <p className="lede">
            Your fee list and any lease or listing text you paste are processed in your browser by
            default. They are not uploaded.
          </p>
        </header>
        <article className="prose">
          <h2>What stays on your device</h2>
          <ul>
            <li>
              <strong>Your answers and fee list.</strong> The checker runs in your browser. Your
              answers are saved in this browser’s local storage so you can come back to them and so
              the listing check and first-page draft can reuse the list. They are not sent to us.
              Use “Start over” or “clear it” in the checker to delete them, or clear site data in
              your browser.
            </li>
            <li>
              <strong>Text you paste.</strong> Lease and listing text is read in your browser to find
              fee names and amounts. It is not uploaded and not saved, and it is not sent to any AI
              service.
            </li>
          </ul>

          <h2>What other services receive</h2>
          <p>Each service below is separate from the tools and gets only what is listed.</p>
          <ul>
            <li>
              <strong>Hosting and network.</strong> The site is served through Cloudflare from our
              own server. As with any website, they and our server see the request itself: IP
              address, browser type, the page requested, and the time. Server logs are kept for
              operations and security.
            </li>
            <li>
              <strong>Analytics.</strong>{' '}
              {ANALYTICS_SRC
                ? 'We use a privacy-focused analytics service to count page views and a few anonymous events such as “check started” and “report generated”. The events carry no fee names, amounts, or pasted text.'
                : 'This build of the site loads no analytics script. If we add one, it will count page views and a few anonymous events such as “check started” and “report generated”, with no fee names, amounts, or pasted text, and this page will be updated first.'}
            </li>
            <li>
              <strong>Feedback and waitlist forms.</strong>{' '}
              {FEEDBACK_URL || WAITLIST_URL
                ? 'These open on a third-party form service. They start empty: nothing from your fee list is filled in or attached. The form service receives only what you type into it.'
                : 'There are none on the site right now. If we add them, they will open on a third-party form service, start empty, and receive only what you type into them.'}
            </li>
            <li>
              <strong>Payments.</strong>{' '}
              {onSale()
                ? 'Payments are processed by Stripe. Card and wallet details are typed into Stripe’s own secure fields on the checkout page; they never reach our server and we never see card numbers. For a purchase our server stores the email address you give at checkout, which product you bought, the amount, the payment status and Stripe’s payment reference. The email is used for your receipt, to send you a one-time link when you ask to restore the purchase on another browser, and to find your order if you contact us. It is not used for marketing. Restore links are delivered by Resend, an email service, which receives your address and the message for that purpose. Each time you open a paid tool, your browser sends a signed token to our server to confirm the purchase is still active; the token identifies the purchase and nothing else. Your fee list and documents are never sent.'
                : 'Nothing on the site is on sale right now, and no payment service is loaded. When paid tools go on sale, payments will be processed by Stripe: card details will go to Stripe only, and our server will store your checkout email, the product, the amount and the payment status. The email will be used for the receipt and for one-time restore links (delivered by Resend), not for marketing. This section will be updated when that happens.'}
            </li>
            <li>
              <strong>Email alerts.</strong>{' '}
              {ALERTS_URL
                ? 'The “email me when the rules change” form opens on a third-party email service and receives only the address you type.'
                : 'There is no email sign-up on the site right now.'}
            </li>
            <li>
              {PRODUCTS.portfolio.live ? (
                <>
                  <strong>Portfolio and documents.</strong> Properties in the Portfolio workspace, the
                  parties and addresses you type into the document generators, and the Word files you
                  download are all created in your browser. The project file you export is a file on your
                  device; it is not uploaded.
                </>
              ) : (
                <>
                  <strong>Documents.</strong> The parties and addresses you type into the document
                  generators, and the Word files you download, are created in your browser and not
                  uploaded.
                </>
              )}
            </li>
          </ul>

          <h2>Cookies</h2>
          <p>
            The tools do not set cookies. Cloudflare may set cookies that are strictly necessary for
            security.
          </p>

          <h2>Changes</h2>
          <p>
            If the data flows above change, this page changes first, with the date. Last updated
            November 16, 2026.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
