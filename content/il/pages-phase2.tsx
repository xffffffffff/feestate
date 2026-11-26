import Link from 'next/link';
import { PackTool } from '@/components/PackTool';
import { BuyBoxUntilUnlocked } from '@/components/Paywall';
import { RestoreLink } from '@/components/RestoreLink';
import { PortfolioTool } from '@/components/PortfolioTool';
import { BuyLink } from '@/components/CheckoutHost';
import { IL_ITEM_DETAIL } from './items-detail';
import { PACK_INCLUDES, PORTFOLIO_INCLUDES } from '@/lib/products';
import { longDate, money } from '@/engine/format';
import type { LocalLayer, Location } from '@/engine/types';
import { PRODUCTS } from '@/lib/site';
import { AlertsLink } from '@/components/FormLinks';
import { ilRuleset } from '@/rules/il';
import type { ContentPage } from '../types';
import { IL_ITEMS } from './items-data';
import { Cite } from './pages-law';
import { LocalLayers, PestDecision } from '@/components/FeeFigures';
import { CheckerCta } from '@/components/CheckerCta';
import { checkerHref } from '@/lib/checkerPrefill';
import { citationUrl } from './citations';

const UPDATED = '2026-11-17';
const REVISED = '2026-11-18';
const rs = ilRuleset;

// ---------- one page per prohibited item, generated from the rules ----------

/** A figure under the rule section, for the item pages that have one (CLAUDE.md, figures on pages). */
const ITEM_FIGURES: Record<string, () => React.ReactNode> = {
  'pest-control-fee': () => <PestDecision />,
};

export const itemPages: ContentPage[] = IL_ITEMS.map((item) => {
  const rule = rs.rules.find((r) => r.id === item.ruleId)!;
  const sub = rule.source.replace('765 ILCS 705/35', '§35');
  const Name = item.name.charAt(0).toUpperCase() + item.name.slice(1);
  const detail = IL_ITEM_DETAIL[item.ruleId];
  const related = item.related.map((slug) => IL_ITEMS.find((i) => i.slug === slug)!);
  return {
    slug: item.slug,
    group: 'item' as const,
    title: item.title,
    description: item.metaDescription,
    h1: item.h1,
    lede: `${rule.summary} This applies to Illinois residential leases entered into after January 1, 2027; units in owner-occupied premises with six or fewer units are exempt.`,
    short: Name,
    // FAQ answers rewritten to stand on their own (40–80 words) on 2026-11-20; "Our reading" lines on
    // six pages brought into line with the Illinois attorney's answers on 2026-11-21.
    updated:
      item.updated ??
      (['il-705-35-c-4', 'il-705-35-c-5', 'il-705-35-c-7', 'il-705-35-c-9', 'il-705-35-c-10', 'il-705-35-c-11'].includes(item.ruleId)
        ? '2026-11-21'
        : '2026-11-20'),
    faqs: detail?.faq,
    Body: () => (
      <>
        <h2 id="rule">{item.headings?.rule ?? 'What the statute says'}</h2>
        {item.answer ? <p className="short-answer">{item.answer}</p> : null}
        <p>
          {rule.summary} <Cite>{sub}</Cite>
        </p>
        {detail ? <p>{detail.scope}</p> : null}
        <p>
          It applies to residential lease agreements entered into after January 1, 2027, unless the
          unit is in owner-occupied premises containing six or fewer units. An existing lease is not
          affected until a new lease agreement is entered into.
        </p>

        <CheckerCta state="il" slug={item.slug} />

        {ITEM_FIGURES[item.slug]?.()}

        <h2 id="names">{item.headings?.names ?? 'Names this charge goes by'}</h2>
        {item.aka ? <p>{item.aka}</p> : null}
        <p>{item.examples.charAt(0).toUpperCase() + item.examples.slice(1)}.</p>
        <p>
          These are examples, not tests. A landlord may not rename a fee to avoid the section, so what
          decides the result is what the charge pays for. <Cite>§35(e)</Cite>
        </p>

        {detail ? (
          <>
            <h2 id="covered">{item.headings?.covered ?? 'Charges that fall under this item'}</h2>
            <ul>
              {detail.covered.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
            <h2 id="outside">{item.headings?.outside ?? 'Look-alike charges this item does not cover'}</h2>
            <ul>
              {detail.notCovered.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </>
        ) : null}

        {item.preserved.length > 0 ? (
          <>
            <h2 id="limits">What the statute leaves in place</h2>
            <ul>
              {item.preserved.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          </>
        ) : null}

        <h2 id="do">{item.headings?.do ?? 'What to do'}</h2>
        <ul>
          <li>{item.action ?? 'Take the charge out of lease agreements entered into after January 1, 2027, and out of your listings.'}</li>
          {detail?.instead.map((x) => (
            <li key={x}>{x}</li>
          ))}
          <li>Check renewals: a new lease agreement entered into at renewal is covered too.</li>
          <li>
            Do not move the same charge under another name. The section limits fees; it does not set
            the rent.
          </li>
          <li>
            Putting the fee on the first page of the lease does not help. Disclosure is for fees that
            are allowed.
          </li>
        </ul>

        {detail ? (
          <>
            <h2 id="questions">Questions landlords ask</h2>
            {detail.faq.map((f) => (
              <div key={f.q}>
                <h3 style={{ fontSize: '1.05rem' }}>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </>
        ) : null}

        <h2 id="related">Related fee rules</h2>
        <ul>
          {related.map((r) => (
            <li key={r.slug}>
              <Link href={`/il/${r.slug}/`}>{r.name.charAt(0).toUpperCase() + r.name.slice(1)}</Link>
            </li>
          ))}
        </ul>

        <h2 id="risk">If it stays in the lease</h2>
        <p>
          A person who claims a violation can bring a civil action, and a court can award injunctive
          relief, monetary relief, attorney’s fees and costs. <Cite>§35(f)</Cite>
        </p>

        <h2 id="check">Check your own fee list</h2>
        <p>
          The <Link href={checkerHref('il', item.slug)}>fee checker</Link> asks what each of your fees pays for and
          tells you which fall under this item. See also the{' '}
          <Link href="/il/banned-fees/">full list of prohibited fees</Link>.
        </p>
      </>
    ),
  };
});

// ---------- local ordinance pages, generated from rules/il/local.json ----------

function LocalBody({ location }: { location: Extract<Location, 'chicago' | 'cook'> }) {
  const layer = rs.local?.layers[location] as LocalLayer;
  const late = layer.limits.late!;
  const deposit = layer.limits.deposit!;
  const moveIn = layer.limits.move_in!;
  const cap = (rent: number) => Math.round(((late.base ?? 0) + (late.rate ?? 0) * Math.max(0, rent - (late.threshold ?? 0))) * 100) / 100;
  return (
    <>
      <h2 id="stack">How it fits with the state law</h2>
      <p>
        The state fee section lets home rule units, non-home rule municipalities and, for unincorporated areas, non-home rule counties regulate rental fees, as long as
        their rules are no less strict than the section. So a property covered by both has to meet
        both: the application fee cap, the ten
        prohibited fees and the disclosure rules of <Cite>765 ILCS 705/35</Cite>, and the local limits
        below.{' '}
        <Cite>§35(d)</Cite>
      </p>
      <LocalLayers location={location} />
      <CheckerCta state="il" slug={location === 'chicago' ? 'chicago-rlto' : 'cook-county-rtlo'} />

      <h2 id="late">Late fees</h2>
      <p>
        A late fee may not be more than {money(late.base ?? 0)} per month for the first{' '}
        {money(late.threshold ?? 0)} of monthly rent, plus {(late.rate ?? 0) * 100}% per month of the
        rent above {money(late.threshold ?? 0)}. <Cite>{late.source}</Cite>
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Monthly rent</th>
              <th>Highest late fee per month</th>
            </tr>
          </thead>
          <tbody>
            {[800, 1200, 1500, 2000, 2500].map((rent) => (
              <tr key={rent}>
                <td>{money(rent)}</td>
                <td>{money(cap(rent))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        The limit is for all late charges on the same month’s rent together: a flat fee and a daily
        or percentage charge on one month’s rent are added up.
      </p>
      <p>
        The state section sets no late fee cap of its own, so this local limit is the one that
        matters. A late fee the lease imposes still has to be on the first page of the lease and in
        the listing under the state law.
      </p>

      <h2 id="deposit">Security deposits</h2>
      {deposit.kind === 'months_cap' ? (
        <p>
          A security deposit may not be more than {deposit.months} times the monthly rent, whatever
          it is called. <Cite>{deposit.source}</Cite>
        </p>
      ) : (
        <p>
          {deposit.note} <Cite>{deposit.source}</Cite>
        </p>
      )}
      <ul>
        {[...(deposit.actions ?? []), ...(deposit.confirm ?? [])].map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>

      <h2 id="move-in">Move-in fees</h2>
      {moveIn.kind === 'note' ? (
        <p>{moveIn.note}</p>
      ) : (
        <>
          <p>
            Move-in fees are allowed only within these conditions. <Cite>{moveIn.source}</Cite>
          </p>
          <ul>
            {[...(moveIn.actions ?? []), ...(moveIn.confirm ?? [])].map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      )}
      <p>
        Under the state law a <Link href="/il/move-in-fee/">move-in fee</Link> is not prohibited, but a
        non-optional one must be disclosed
        on the first page of the lease and in the listing. A fee for an in-person move-in or
        move-out walk-through is a different matter: see{' '}
        <Link href="/il/move-in-move-out-inspection-fee/">walk-through fees</Link>.
      </p>

      {location === 'chicago' ? (
        <>
          <h2 id="pest">Pest control</h2>
          <p>
            In Chicago, the landlord must provide professional pest control for bed bugs (Chicago
            Municipal Code § 7-28-830), and § 14X-3-308 divides the duty to eliminate other insects and
            rodents between owner and occupant. For Illinois residential leases entered into after
            January 1, 2027, except units in owner-occupied premises with six or fewer units, the state
            law prohibits a fee or fine for pest abatement or removal where the tenant in no way
            contributed to the infestation. <Cite>§35(c)(10)</Cite> See{' '}
            <Link href="/il/pest-control-fee/">pest control fees</Link>.
          </p>
        </>
      ) : null}

      {layer.remedies?.length ? (
        <>
          <h2 id="remedies">If a lease term breaks the ordinance</h2>
          <ul>
            {layer.remedies.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </>
      ) : null}

      <h2 id="who">Who is outside the ordinance</h2>
      <p>{layer.exclusion}</p>

      <h2 id="tool">What the fee checker does with this</h2>
      <p>{layer.coverageNote}</p>
      <p>
        Choose this location in the{' '}
        <Link href={checkerHref('il', location === 'chicago' ? 'chicago-rlto' : 'cook-county-rtlo')}>fee checker</Link> and enter the monthly
        rent. A late fee{deposit.kind === 'months_cap' ? ' or deposit' : ''} above the local limit is
        marked “over a limit”, with the section it comes from.
      </p>

      <h2 id="sources">Sources</h2>
      <ul>
        {layer.sources.map((s) => (
          <li key={s.url}>
            <a href={s.url} rel="noopener noreferrer">
              {s.label}
            </a>
          </li>
        ))}
      </ul>
      <p className="small muted">
        Local rules version {rs.local?.version}, checked {longDate(rs.local?.lastVerified ?? UPDATED)}.
        Ordinances are amended; read the current text before relying on this page.
      </p>
    </>
  );
}

export const chicagoPage: ContentPage = {
  slug: 'chicago-rlto',
  group: 'local',
  title: 'Chicago RLTO and the 2027 Illinois Fee Law',
  description:
    'How Chicago’s RLTO adds to the 2027 Illinois fee law: the § 5-12-140(h) late fee formula, § 5-12-080 deposit rules, and what it says about move-in fees.',
  h1: 'Chicago: the RLTO on top of the state fee law',
  lede: 'Chicago landlords have to meet both the state fee section and the city’s Residential Landlord and Tenant Ordinance. The state law caps application fees and prohibits ten kinds of fees; the RLTO is where the late fee limit and the deposit rules are.',
  short: 'Chicago RLTO',
  updated: '2026-11-26',
  aboutLaws: [
    {
      name: 'Chicago Residential Landlord and Tenant Ordinance',
      identifier: 'Chicago Municipal Code ch. 5-12',
      url: citationUrl('Chicago Municipal Code ch. 5-12'),
      jurisdiction: 'Chicago, Illinois',
    },
  ],
  ownSources: true,
  Body: () => <LocalBody location="chicago" />,
};

export const cookPage: ContentPage = {
  slug: 'cook-county-rtlo',
  group: 'local',
  title: 'Cook County RTLO and the 2027 Illinois Fee Law',
  description:
    'How the Cook County RTLO adds to the 2027 Illinois fee law: the § 42-104(f)(9) late fee limit, the 1.5-month deposit cap, and itemized move-in fees.',
  h1: 'Suburban Cook County: the RTLO on top of the state fee law',
  lede: 'Outside Chicago, most Cook County rentals are covered by the county’s Residential Tenant and Landlord Ordinance as well as the state fee section. The RTLO caps late fees and deposits and sets conditions on move-in fees.',
  short: 'Cook County RTLO',
  updated: '2026-11-26',
  aboutLaws: [
    {
      name: 'Cook County Residential Tenant and Landlord Ordinance',
      identifier: 'Cook County Code ch. 42, art. IV',
      url: citationUrl('Cook County Code ch. 42, art. IV'),
      jurisdiction: 'Cook County, Illinois',
    },
  ],
  ownSources: true,
  Body: () => <LocalBody location="cook" />,
};

// ---------- checklist ----------

const CHECKLIST: { title: string; items: string[] }[] = [
  {
    title: 'Before you sign or renew anything dated January 1, 2027 or later',
    items: [
      'List every fee in your lease, application and listing, with what each one pays for.',
      'Check whether the property is exempt: owner-occupied and six or fewer units, both.',
      'Note which leases renew in 2027: a new agreement signed at renewal is covered.',
      'Record the date each lease is entered into: the move-in date alone does not decide coverage.',
    ],
  },
  {
    title: 'Take out what is prohibited',
    items: [
      'Lease renewal and modification fees.',
      'After-hours maintenance request fees, maintenance travel fees, hotline fees, routine maintenance and upkeep fees.',
      'Fees for contacting you or your manager about maintenance, service or lease questions.',
      'Pest abatement fees where the tenant in no way contributed to the infestation.',
      'Move-in and move-out in-person walk-through fees.',
      'Eviction notice or filing fees charged before a court grants an eviction order.',
      'Add-on fees at application that duplicate screening costs or cover something else.',
    ],
  },
  {
    title: 'Application fee',
    items: [
      'Total charge to apply, background check included, is $50 or less — or the third-party exception applies.',
      'If an applicant provides a reusable screening report that meets 765 ILCS 705/30, you do not charge a fee to access it or an application screening fee.',
      'If you rely on the exception, all three conditions hold: the check actually cost more than $50, you pay the provider first, and you bill the applicant within 14 days of the service with the provider’s receipt, for no more than the receipt shows.',
      'You do not treat an unpaid third-party background check fee as a ground for eviction in the first year of the lease.',
    ],
  },
  {
    title: 'Disclose what is left',
    items: [
      'Every non-optional fee is stated on the first page of the lease, one-time and recurring. Optional fees the tenant chose are listed separately.',
      'A fee charged only when something happens, such as a late fee, is listed with what triggers it and its amount or formula, outside any total.',
      'A refundable security deposit is shown on its own line, outside the fee totals.',
      'An application fee already paid is shown as paid, not as due at signing.',
      'The Summary of Rights for Safer Homes is the first page of the lease, signed by each tenant at the bottom of each page, and the fee page follows it.',
      'Every non-optional fee is in the listing, or on a page the listing links to, from the day the unit is listed.',
      'The lease disclosure or the listing says whether rent includes utilities.',
      'Syndicated copies of the listing still show the fees.',
      'At renewal, one-time move-in charges are not charged again without a lawful basis of their own.',
    ],
  },
  {
    title: 'Local rules',
    items: [
      'Chicago: all late charges on one month’s rent within the RLTO formula (at $1,500 rent, $60: a $75 late fee is $15 over); deposit held and returned as the RLTO requires.',
      'Suburban Cook County: late fee within the RTLO formula; deposit not more than 1.5 months’ rent; itemized list for any move-in fee.',
      'Elsewhere: check whether your municipality has its own ordinance.',
    ],
  },
  {
    title: 'Keep on file',
    items: [
      'The fee list you checked, with the date and the result for each fee.',
      'Provider receipts and dated applicant bills for any background check over $50.',
      'A copy of each listing as published.',
      'The signed lease, and dated bills for the fees you charge. Section 35 sets no general retention period for these records.',
    ],
  },
];

export const checklistPage: ContentPage = {
  slug: 'compliance-checklist',
  group: 'more',
  title: 'Illinois Landlord Checklist for the 2027 Fee Law',
  description:
    'Printable checklist for Illinois landlords under 765 ILCS 705/35: prohibited fees, the application fee cap, first-page and listing disclosure, local rules.',
  h1: 'Landlord checklist for the 2027 Illinois rental fee law',
  lede: 'One page to work through before your first lease or renewal dated January 1, 2027 or later. Section 35 reaches leases entered into after that date; this list includes January 1 itself as a precaution. Print it, or tick the boxes here.',
  short: 'Printable checklist',
  updated: '2026-11-21',
  Body: () => (
    <>
      {CHECKLIST.map((group) => (
        <section key={group.title}>
          <h2 style={{ fontSize: '1.2rem' }}>{group.title}</h2>
          <div className="choices" style={{ marginBottom: '1em' }}>
            {group.items.map((item) => (
              <label className="choice" key={item}>
                <input type="checkbox" />
                <span>{item}</span>
              </label>
            ))}
          </div>
        </section>
      ))}
      <div className="btn-row no-print" style={{ margin: '1.2em 0' }}>
        <Link className="btn" href="/il/#checker">
          Check your fees item by item
        </Link>
        <AlertsLink />
      </div>
      <p className="no-print">
        For the disclosures, the free{' '}
        <Link href="/il/first-page-disclosure/#tool">first-page generator</Link> builds the fee page.
        The <Link href="/il/landlord-pack/">Landlord Pack</Link> turns the same fee list into Word
        documents: the first page, a fee addendum, and wording for listings and notices.
      </p>
      <p className="small muted">
        The boxes are not saved. This checklist follows the enacted text of 765 ILCS 705/35 and the
        local items on our <Link href="/il/chicago-rlto/">Chicago</Link> and{' '}
        <Link href="/il/cook-county-rtlo/">Cook County</Link> pages. For the page order, see{' '}
        <Link href="/il/first-page-disclosure/#conflict">what is still open about the first page</Link>.
        Working through it does not mean a lease complies with the law.
      </p>
    </>
  ),
};

// ---------- tenants ----------

export const tenantsPage: ContentPage = {
  slug: 'tenants',
  group: 'more',
  title: 'Illinois Tenants: Fees You May Not Owe Under the 2027 Law',
  description:
    'Covered Illinois leases entered into after January 1, 2027: prohibited fees, first-page disclosure, the $50 application fee cap and its exception, getting help.',
  h1: 'For tenants: fees you may not owe under the 2027 Illinois law',
  lede: 'This site is written for landlords, but the law it explains gives tenants specific protections. Here is what it says, in plain terms, and what it does not cover.',
  short: 'For tenants',
  updated: '2026-11-26',
  Body: () => (
    <>
      <h2 id="applies">First: does it apply to your lease?</h2>
      <ul>
        <li>
          It applies to leases entered into after January 1, 2027. A lease you signed earlier is not
          covered; a new lease signed at renewal is. <Cite>§35(e)</Cite>
        </li>
        <li>
          It does not apply if your landlord lives in the building and the building has six or fewer
          units. <Cite>§35(e)</Cite>
        </li>
      </ul>

      <h2 id="first-page">A fee that is not on the first page of the lease</h2>
      <p>
        Every non-optional fee has to be stated on the first page of the lease. If a fee is not
        stated there, the tenant is not liable to pay it. <Cite>§35(b)</Cite> Section 35 does not
        say that a disclosure given later fixes this, and a later signature cannot make a
        prohibited fee lawful.
      </p>

      <h2 id="prohibited">Fees a landlord may not charge</h2>
      <ul>
        {rs.rules
          .filter((r) => r.kind === 'prohibited')
          .map((r) => {
            const item = IL_ITEMS.find((i) => i.ruleId === r.id);
            return (
              <li key={r.id}>
                {item ? (
                  <>
                    <Link href={`/il/${item.slug}/`}>{item.name.charAt(0).toUpperCase() + item.name.slice(1)}</Link>:{' '}
                  </>
                ) : null}
                {r.summary} <Cite>{r.source.replace('765 ILCS 705/35', '§35')}</Cite>
              </li>
            );
          })}
      </ul>
      <p>
        A landlord may not rename a fee to get around this. What matters is what the charge pays for.{' '}
        <Cite>§35(e)</Cite>
      </p>

      <h2 id="application">Application fees</h2>
      <p>
        An application fee, background checks included, may not be more than $50. A third-party
        background check can cost you more only if it actually cost more than $50, the landlord paid
        for it first, and the landlord billed you within 14 days of the service with the provider’s
        receipt. Without the bill and receipt in that time, the fee is waived. Under no circumstances
        can that fee be a basis for eviction during the first year of the lease.{' '}
        <Cite>§35(c)(1)</Cite>
      </p>

      <h2 id="not-covered">What this law does not do</h2>
      <p>
        It does not cap <Link href="/il/late-fee/">late fees</Link>,{' '}
        <Link href="/il/security-deposit/">security deposits</Link> or{' '}
        <Link href="/il/move-in-fee/">move-in fees</Link>, and it does not ban them.
        Other laws may: local ordinances such as <Link href="/il/chicago-rlto/">Chicago</Link>’s and{' '}
        <Link href="/il/cook-county-rtlo/">suburban Cook County</Link>’s, and, for a deposit in a
        mobile home park it covers, the Mobile Home Landlord and Tenant Rights Act (one month’s
        rent, 765 ILCS 745/12(b)).
      </p>

      <h2 id="remedy">If you think a fee breaks the rule</h2>
      <p>
        The statute lets a person bring a civil action; a court can award injunctive relief, monetary
        relief, attorney’s fees and costs. <Cite>§35(f)</Cite> Section 35 sets no deadline for a
        landlord to refund a fee. Keep the listing as it was published, the signed lease, and dated
        bills and receipts. Whether to go to court, and how, depends on your situation. This site does not give legal advice or take cases. Illinois Legal Aid Online
        (illinoislegalaid.org) has free information for renters and can point you to legal help.
      </p>

      <h2 id="tool">Using the checker as a tenant</h2>
      <p>
        You can run the <Link href="/il/#checker">fee checker</Link> on the fees in your own lease. It
        is worded for landlords, but the results and citations are the same. Nothing you enter leaves
        your browser.
      </p>
    </>
  ),
};

// ---------- paid products ----------

export const packPage: ContentPage = {
  slug: 'landlord-pack',
  group: 'product',
  title: 'Illinois Landlord Pack: Fee Disclosure Templates in Word',
  description:
    'Word templates filled in from your fee list: first-page fee disclosure, lease fee addendum, listing and notice wording, Chicago and Cook County key-point cards.',
  h1: 'Landlord Pack: your fee documents, in Word',
  lede: 'The fee checker and the first-page generator are free. The pack turns the same fee list into editable Word documents you can drop into your lease and listings.',
  short: 'Landlord Pack (templates)',
  updated: '2026-11-21',
  printToolOnly: true,
  Lead: () => <BuyBoxUntilUnlocked product="pack" includes={PACK_INCLUDES} />,
  Tool: () => <PackTool slug="il" />,
  Body: () => (
    <>
      <h2 id="included">What is in the pack</h2>
      <ul>
        {PACK_INCLUDES.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <h2 id="how">How it works</h2>
      <ol>
        <li>
          Run the free <Link href="/il/#checker">fee checker</Link>. The documents are built from that
          list, and fees the check marks as prohibited are left out.
        </li>
        <li>
          Add the parties, the premises and the utilities on the{' '}
          <Link href="/il/first-page-disclosure/#tool">first-page generator</Link>.
        </li>
        <li>Open a document above and download it as Word, print it, or copy the text.</li>
      </ol>
      <h2 id="limits">What it is not</h2>
      <p>
        These are templates and starting points. They are not a lease, not legal advice, and using
        them does not mean a lease complies with the law.
      </p>
      <h2 id="buy">Buying and unlocking</h2>
      <p>
        You pay once on our <BuyLink product="pack">checkout</BuyLink>; card details go
        straight to our payment processor. This browser is unlocked the moment you pay. On another
        browser or device, open <RestoreLink>Restore a purchase</RestoreLink>, enter the email you
        paid with, and use the one-time link we send. Your fee list is not sent with the purchase and
        stays in your browser.
      </p>
      <p>
        Updates to the pack, for example when the rules change, are included at no extra charge for
        as long as we offer it. Documents you already downloaded do not change: create them again to
        get the update. See the <Link href="/terms/#updates">terms of sale</Link>.
      </p>
    </>
  ),
};

export const portfolioPage: ContentPage = {
  slug: 'portfolio',
  group: 'product',
  title: 'FeeState Portfolio: Fee Checks for Many Illinois Rentals',
  description:
    'For property managers: check fee lists for many Illinois properties against the 2027 fee law in one workspace, spot repeated problems and track fixes.',
  h1: 'Portfolio: one fee check for every property you manage',
  lede: 'For property managers and owners with several buildings. Each property keeps its own location and lease answers; the summary shows where the same fee is a problem across the portfolio.',
  short: 'Portfolio (property managers)',
  noindex: !PRODUCTS.portfolio.live,
  updated: UPDATED,
  Tool: () => <PortfolioTool slug="il" />,
  Body: () => (
    <>
      <h2 id="included">What you get</h2>
      <ul>
        {PORTFOLIO_INCLUDES.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
      <h2 id="data">Where your data lives</h2>
      <p>
        There are no accounts. The portfolio is stored in this browser only. To use it on another
        device or hand it to a colleague, export the project file and import it there. That also
        means there is no automatic sync and no shared live copy: if two people edit, the last import
        wins.
      </p>
      <h2 id="record">The review record</h2>
      <p>
        The CSV export has one row per fee per property: what the fee pays for, the result, the
        section it rests on, what to do, whether it is marked done, the rules version and the date.
        It is a record of a self-check, not a certificate.
      </p>
      <h2 id="limits">Limits</h2>
      <p>
        Portfolio uses the same rules as the free checker: the state fee section, and the Chicago and
        Cook County items listed on those pages. It does not review lease terms other than fees.
      </p>
    </>
  ),
};
