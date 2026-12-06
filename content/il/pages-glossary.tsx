import Link from 'next/link';
import { NameDecision } from '@/components/FeeFigures';
import { STATUS_SHORT } from '@/engine/format';
import { ilRuleset as rs } from '@/rules/il';
import type { ContentPage } from '../types';
import { IL_FEE_NAMES } from './fee-names';
import { UNSORTED_PAGES, buildGlossary, type GlossaryName } from './glossary';
import { Cite } from './pages-law';
import { LEDE_SCOPE } from './pages-fees';

// The fee name glossary, added 2026-12-04. Every row is worked out from the checker's own data
// (content/il/glossary.ts): the kind of charge a name is sorted under, what the checker says about
// it, and the question that decides it. The only sentences written for this page are the opening,
// the headings and the lines on how to read it, which repeat what the guides already say about names
// (§35(e)). Published after the Illinois-licensed attorney's reviews of November 26 and December 3,
// 2026; an Illinois-licensed attorney reviewed it on 2026-12-06 (REVIEW_STEPS `pages`).

export const GLOSSARY_ADDED = '2026-12-04';

function Names({ names }: { names: GlossaryName[] }) {
  return (
    <ul className="names">
      {names.map((n) => (
        <li key={n.id} id={n.id}>
          <span className="names-name">{n.name}</span>
          {n.also.length ? <span className="names-also">Also offered: {n.also.join('; ')}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function GlossaryBody() {
  const { sections, unsorted } = buildGlossary();
  const other = rs.purposes.find((p) => p.id === 'other')?.outcome;
  return (
    <>
      <h2 id="how">How to read this glossary</h2>
      <p>
        A landlord may not rename a fee to avoid the section. <Cite>§35(e)</Cite> So the name on a fee decides
        nothing: what it pays for does. When you type a fee’s name into the{' '}
        <Link href="/il/#checker">fee checker</Link>, the name only suggests which kind of charge to ask about. The
        checker then asks what the fee pays for, and the answer gives the result. A name that points to a prohibited
        item is not a verdict, and neither is a name that sounds harmless.
      </p>
      <p>
        Each section below lists names the checker sorts under one kind of charge, what it says about names like
        them, and the question it asks next, with the result each answer gives. Where a name could be more than one
        kind of charge, the other kinds are listed with it.
      </p>
      <NameDecision />
      <nav aria-label="Kinds of charge" className="glossary-toc">
        <ul>
          {sections.map((s) => (
            <li key={s.id}>
              <a href={`#${s.id}`}>{s.label}</a>
            </li>
          ))}
          <li>
            <a href="#not-sorted">Names the checker does not sort</a>
          </li>
        </ul>
      </nav>

      {sections.map((s) => (
        <section key={s.id}>
          <h2 id={s.id}>{s.label}</h2>
          {s.kinds.map((k) => (
            <div key={k.id} className="glossary-kind">
              <h3>{k.title}</h3>
              <p>
                {k.prompt}
                {k.hints.length ? (
                  <>
                    {' '}
                    Items this kind of name points to:{' '}
                    {k.hints.map((h, i) => (
                      <span key={h.href}>
                        {i ? '; ' : ''}
                        <Link href={h.href}>{h.label}</Link> (<Cite>{h.source}</Cite>)
                      </span>
                    ))}
                    .
                  </>
                ) : null}
              </p>
              <Names names={k.names} />
            </div>
          ))}
          {s.answers.length ? (
            <>
              <p className="glossary-q">
                <strong>The checker’s next question:</strong> {s.question}
              </p>
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>If it pays for</th>
                      <th>The checker says</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.answers.map((a) => (
                      <tr key={a.label}>
                        <td>{a.label}</td>
                        <td>
                          {a.status ? <span className={`badge ${a.status}`}>{STATUS_SHORT[a.status]}</span> : null}
                          {a.status === 'prohibited' ? null : <> {a.result}</>}
                          {a.source ? (
                            <>
                              {' '}
                              <Cite>{a.source}</Cite>
                            </>
                          ) : null}
                          {a.href ? (
                            <>
                              {' '}
                              · <Link href={a.href}>guide</Link>
                            </>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : s.outcome ? (
            <p className="glossary-q">
              <strong>The checker says:</strong> {s.outcome.result}. {s.outcome.note}
            </p>
          ) : null}
          {s.guides.length ? (
            <p className="small">
              More:{' '}
              {s.guides.map((g, i) => (
                <span key={g.href}>
                  {i ? ' · ' : ''}
                  <Link href={g.href}>{g.label}</Link>
                </span>
              ))}
            </p>
          ) : null}
        </section>
      ))}

      <h2 id="not-sorted">Names the checker does not sort</h2>
      <p>
        These names match none of the kinds above, so the checker suggests none: you pick what the fee pays for.{' '}
        {other?.type === 'unknown' ? other.reason : null}
      </p>
      <ul className="names">
        {unsorted.map((n) => (
          <li key={n.id} id={n.id}>
            <span className="names-name">
              {UNSORTED_PAGES[n.name] ? <Link href={UNSORTED_PAGES[n.name]!}>{n.name}</Link> : n.name}
            </span>
          </li>
        ))}
      </ul>

      <h2 id="related">Related pages</h2>
      <ul>
        <li>
          <Link href="/il/banned-fees/">The ten prohibited fees</Link>, item by item.
        </li>
        <li>
          <Link href="/il/admin-fee/">Administrative fees</Link>: checking a charge that pays for several things.
        </li>
        <li>
          <Link href="/il/first-page-disclosure/">First page of the lease</Link>: where the fees that are left go.
        </li>
      </ul>
    </>
  );
}

export const glossaryPage: ContentPage = {
  slug: 'rental-fee-glossary',
  group: 'more',
  title: 'Illinois Rental Fee Names: A Glossary for Landlords',
  description: `${IL_FEE_NAMES.length} rental fee names, sorted the way FeeState’s Illinois fee checker sorts them, with the question that decides each under §35.`,
  h1: 'Rental fee names, and what decides each one',
  lede: `Leases and listings call the same charge many things. This glossary lists ${IL_FEE_NAMES.length} names, the kind of charge FeeState’s fee checker sorts each one under, and the question that decides it under Section 35 of the Illinois Landlord and Tenant Act. ${LEDE_SCOPE}`,
  short: 'Fee name glossary',
  updated: GLOSSARY_ADDED,
  published: GLOSSARY_ADDED,
  Body: GlossaryBody,
};
