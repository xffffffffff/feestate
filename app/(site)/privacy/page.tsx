import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/SiteChrome';
import { shareMetadata } from '@/lib/structuredData';
import {
  BRAND,
  GTM_ID,
  ICO_COMPLAINT_URL,
  ICO_REGISTER_URL,
  ICO_REGISTRATION,
  onSale,
  SELLER_ADDRESS,
  SELLER_NAME,
  SELLER_REGISTRATION,
  SUPPORT_EMAIL,
} from '@/lib/site';

const description = `What ${BRAND} does and does not collect: your fee list and pasted text are processed in your browser by default.`;

export const metadata: Metadata = {
  title: 'Privacy',
  description,
  alternates: { canonical: '/privacy/' },
  ...shareMetadata({ title: 'Privacy', description, url: '/privacy/' }),
};

/** Google Analytics 4 cookie names: _ga, and _ga_ followed by the property's ID. Shown as code so the
 *  trailing underscore reads as part of a name, not a typo. */
const GA_COOKIES = (
  <>
    <code>_ga</code> and <code>{'_ga_<ID>'}</code>
  </>
);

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
          <h2>Who runs this site</h2>
          <p>
            {BRAND} is operated by {SELLER_NAME}. {SELLER_REGISTRATION}. Its registered office is at{' '}
            {SELLER_ADDRESS}. {SELLER_NAME} is registered with the UK Information Commissioner’s Office
            (ICO) as a data controller, registration number {ICO_REGISTRATION} (
            <a href={ICO_REGISTER_URL} rel="noopener noreferrer">
              see the ICO register
            </a>
            ).
          </p>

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
              {GTM_ID ? (
                <>
                  We use Google Analytics, loaded through Google Tag Manager, to count page views, see
                  which sites and searches bring visitors, and count a few anonymous events such as
                  “check started” and “report generated”. For visitors in the United States and other
                  regions outside those listed next, Google Analytics sets its analytics cookies,
                  named {GA_COOKIES} (the ID is this site’s Analytics property), to tell visits apart.
                  For visitors in the European Economic Area, the United Kingdom and Switzerland,
                  analytics storage is set to “denied”: no analytics cookies are set and Google
                  receives only cookieless measurements. No advertising cookies are set anywhere.
                  Google receives the page address, the referring site, browser and device
                  information and your IP address, and processes them under its own privacy policy.
                  The events carry no fee names, amounts, or pasted text. Google Tag Manager is not
                  loaded on the purchase-restore page.
                </>
              ) : (
                'This build of the site loads no analytics script. If we add one, it will count page views and a few anonymous events such as “check started” and “report generated”, with no fee names, amounts, or pasted text, and this page will be updated first.'
              )}
            </li>
            <li>
              <strong>Feedback and waitlist forms.</strong> Where the site offers them, they open on
              a third-party form service and start empty: we do not fill in or attach anything from
              your fee list. The form service handles what you type, and the technical data of your
              visit to its site, under its own privacy policy.
            </li>
            <li>
              <strong>Payments.</strong>{' '}
              {onSale()
                ? 'Payments are processed by Stripe. Card and wallet details are typed into Stripe’s own secure fields on the checkout page; they never reach our server and we never see card numbers. When you start a payment, our server stores the email address you give at checkout, the product, the amount, the payment status and Stripe’s payment reference. It keeps that record also when the payment is not completed, so that an interrupted payment can be checked instead of charged twice; your browser keeps a note of the order number until the purchase is unlocked. The email is used for your receipt, to send you a one-time link when you ask to restore the purchase on another browser, and to find your order if you contact us. It is not used for marketing. Restore links are delivered by Resend, an email service, which receives your address and the message for that purpose. Each time you open a paid tool, your browser sends a signed token to our server to confirm the purchase is still active; the token identifies the purchase and nothing else. Your fee list and documents are never sent.'
                : 'Nothing on the site is on sale right now, and no payment service is loaded. When paid tools go on sale, payments will be processed by Stripe: card details will go to Stripe only, and our server will store your checkout email, the product, the amount and the payment status. The email will be used for the receipt and for one-time restore links (delivered by Resend), not for marketing. This section will be updated when that happens.'}
            </li>
            <li id="videos">
              <strong>Videos.</strong> Some pages show a {BRAND} video hosted on YouTube, a Google
              service. Until you press play, the page shows a still image served by this site and
              loads nothing from YouTube. When you press play or choose a chapter, the player loads
              from youtube-nocookie.com, YouTube’s privacy-enhanced mode. From then on Google receives
              your IP address, browser and device information and the address of this site, and
              YouTube may store data in your browser; Google processes this under its own privacy
              policy. The links under each video also open it on youtube.com.
            </li>
            <li>
              <strong>Email alerts.</strong> Where the site offers an “email me when the rules
              change” form, it opens on a third-party email service. We do not send it your fee
              list. The service handles the address you type, and the technical data of your visit
              to its site, under its own privacy policy.
            </li>
            <li>
              <strong>Documents and the Portfolio workspace.</strong> The parties and addresses you
              type into the document generators, the Word files you download, and (where Portfolio is
              offered) the properties in its workspace are created in your browser and not uploaded.
              A Portfolio project file you export is a file on your device.
            </li>
          </ul>

          <h2>Cookies</h2>
          <p>
            The tools themselves do not set cookies. Google Analytics sets analytics cookies (
            {GA_COOKIES}) for visitors outside the European Economic Area, the United Kingdom and
            Switzerland; for visitors in those regions it sets none. You can block or delete these
            cookies in your browser without affecting the tools. Cloudflare may set cookies that are
            strictly necessary for security. If you play a video, YouTube may set its own cookies or
            similar browser storage; until you press play, it sets none.
          </p>

          <h2 id="complaints">Questions and complaints</h2>
          <p>
            For questions about how your data is handled, write to us at{' '}
            {SUPPORT_EMAIL ? (
              <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
            ) : (
              'the registered office address above'
            )}
            . You also have the right to complain to the Information Commissioner’s Office (ICO), the
            UK data protection regulator, on{' '}
            <a href={ICO_COMPLAINT_URL} rel="noopener noreferrer">
              the ICO’s complaints page
            </a>
            .
          </p>

          <h2>Changes</h2>
          <p>
            If the data flows above change, this page changes first, with the date. Last updated
            December 4, 2026.
          </p>
        </article>
      </main>
      <SiteFooter />
    </>
  );
}
