'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { addendumIssues, buildAddendum, buildFirstPage, buildLocalCard, buildWordingPack, firstPageIssues, wordingPackIssues, type DocModel } from '@/engine';
import { DocPreview } from '@/components/DocPreview';
import { BuyBox } from '@/components/Paywall';
import { DocActions } from '@/components/docs/DocActions';
import { useDocs } from '@/components/docs/useDocs';
import { useEntitlement } from '@/lib/entitlements';
import { EXAMPLE_GROUPS, EXAMPLE_PARTY, EXAMPLE_UTILITIES } from '@/components/docs/examples';
import { getFirstPagePolicy } from '@/rules';
import { PACK_INCLUDES } from '@/lib/products';


type DocId = 'first-page' | 'addendum' | 'wording' | 'chicago' | 'cook';

export function PackTool({ slug }: { slug: string }) {
  const { rs, state, setState, loaded, groups, scope, party } = useDocs(slug);
  const { unlocked } = useEntitlement('pack');
  const [active, setActive] = useState<DocId>('first-page');
  // Before purchase: the visitor's own documents are cut short, so offer the whole of each
  // document built from made-up data, marked EXAMPLE. A link to #example (the report's "see the
  // documents" link) opens straight on the complete example.
  const [showExample, setShowExample] = useState(false);
  useEffect(() => {
    const pick = () => {
      if (window.location.hash === '#example') setShowExample(true);
    };
    pick();
    window.addEventListener('hashchange', pick);
    return () => window.removeEventListener('hashchange', pick);
  }, []);
  const example = !unlocked && showExample;
  const { utilities, firstPage, intake } = state;
  const rent = party.monthlyRent;
  const policy = getFirstPagePolicy(slug);

  // Open items are listed on screen above each document: the documents themselves carry no DRAFT mark.
  const docs: { id: DocId; label: string; doc: DocModel | null; issues?: string[] }[] = [
    {
      id: 'first-page',
      label: 'First-page disclosure',
      doc: buildFirstPage({ party, groups, utilities, options: firstPage, rs, scope, markDraft: policy.markDraft, deliveryNote: policy.deliveryNote }),
      issues: firstPageIssues({ groups, utilities, options: firstPage }),
    },
    {
      id: 'addendum',
      label: 'Fee addendum',
      doc: buildAddendum({ party, groups, utilities, rs, scope, noNonOptionalFees: firstPage.noNonOptionalFees }),
      issues: addendumIssues({ groups, utilities, rs, noNonOptionalFees: firstPage.noNonOptionalFees }),
    },
    { id: 'wording', label: 'Wording pack', doc: buildWordingPack({ groups, utilities, rs, scope }), issues: wordingPackIssues({ groups, utilities }) },
    { id: 'chicago', label: 'Chicago card', doc: buildLocalCard({ rs, location: 'chicago', monthlyRent: intake.location === 'chicago' ? rent : null }) },
    { id: 'cook', label: 'Cook County card', doc: buildLocalCard({ rs, location: 'cook', monthlyRent: intake.location === 'cook' ? rent : null }) },
  ];
  const exampleOptions = { pageOrder: 'summary_first' as const, includeOptional: true, includeAck: true, noNonOptionalFees: false };
  const asExample = (d: DocModel | null): DocModel | null => (d ? { ...d, watermark: 'EXAMPLE' } : null);
  const exampleDocs: Record<DocId, DocModel | null> = {
    'first-page': buildFirstPage({ party: EXAMPLE_PARTY, groups: EXAMPLE_GROUPS, utilities: EXAMPLE_UTILITIES, options: exampleOptions, rs, watermark: 'EXAMPLE', deliveryNote: policy.deliveryNote }),
    addendum: asExample(buildAddendum({ party: EXAMPLE_PARTY, groups: EXAMPLE_GROUPS, utilities: EXAMPLE_UTILITIES, rs })),
    wording: asExample(buildWordingPack({ groups: EXAMPLE_GROUPS, utilities: EXAMPLE_UTILITIES, rs })),
    chicago: asExample(buildLocalCard({ rs, location: 'chicago', monthlyRent: 1450 })),
    cook: asExample(buildLocalCard({ rs, location: 'cook', monthlyRent: 1450 })),
  };
  const current = docs.find((d) => d.id === active) ?? docs[0]!;
  // Any fee in the list counts: one held back, an application fee or a prohibited fee still means
  // there is a list, with its open items shown.
  const feeCount = state.fees.filter((f) => f.name.trim()).length;

  return (
    <div id="tool">
      {!unlocked ? (
        <div className="no-print" style={{ marginBottom: 16 }}>
          <BuyBox product="pack" includes={PACK_INCLUDES} />
        </div>
      ) : null}

      <div className="card no-print">
        <h2>Your documents</h2>
        {!loaded ? (
          <p className="muted">Looking for a saved fee list…</p>
        ) : feeCount === 0 ? (
          <div className="panel">
            <strong>No fee list in this browser yet</strong>
            The documents fill themselves in from your fee check. <Link href={`/${slug}/#checker`}>Run the fee checker</Link>{' '}
            first, then add the parties and utilities on the{' '}
            <Link href={`/${slug}/first-page-disclosure/#tool`}>first-page generator</Link>.
          </div>
        ) : (
          <p className="muted">
            Filled in from your fee check ({groups.nonOptional.length} non-optional, {groups.optional.length} optional
            {groups.held.length ? `, ${groups.held.length} left out until settled` : ''}
            {groups.prohibited.length ? `, ${groups.prohibited.length} prohibited and left out` : ''}). Parties, premises and
            utilities come from the <Link href={`/${slug}/first-page-disclosure/#tool`}>first-page generator</Link>.
          </p>
        )}

        <div className="tabs" role="tablist" aria-label="Documents">
          {docs.map((d) => (
            <button key={d.id} type="button" role="tab" aria-selected={active === d.id} className="tab" onClick={() => setActive(d.id)}>
              {d.label}
            </button>
          ))}
        </div>

        {!example && current.doc && feeCount > 0 && current.issues?.length ? (
          <div className="panel warn" role="status">
            <strong>Settle these before you use this document</strong>
            <ul style={{ marginTop: 6 }}>
              {current.issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        ) : null}
        {current.doc && unlocked ? <DocActions doc={current.doc} /> : null}
        {current.doc && !unlocked ? (
          <div className="btn-row" id="example">
            <div className="seg" role="group" aria-label="What to preview">
              <button type="button" className={`seg-btn ${example ? '' : 'is-on'}`} aria-pressed={!example} onClick={() => setShowExample(false)}>
                Yours (first part)
              </button>
              <button type="button" className={`seg-btn ${example ? 'is-on' : ''}`} aria-pressed={example} onClick={() => setShowExample(true)}>
                Complete example
              </button>
            </div>
            <span className="hint">
              {example
                ? 'The whole document, filled in from made-up data. Yours is built from your own fee list.'
                : 'The first part of your own document. Download, print and copy come with the pack.'}
            </span>
          </div>
        ) : null}
      </div>

      <div style={{ marginTop: 20 }} role="tabpanel" className={unlocked ? undefined : 'no-print'}>
        {example ? (
          exampleDocs[current.id] ? <DocPreview doc={exampleDocs[current.id]!} /> : <p className="muted">Not available for this state.</p>
        ) : current.doc ? (
          <DocPreview
            doc={current.doc}
            limit={unlocked ? undefined : 5}
            fixes={
              current.id === 'first-page'
                ? [
                    ...(firstPage.includeOptional && groups.optional.length
                      ? [{ label: 'Leave out the optional fees', run: () => setState((s) => ({ ...s, firstPage: { ...s.firstPage, includeOptional: false } })) }]
                      : []),
                    ...(firstPage.includeAck
                      ? [{ label: 'Leave out the signature lines', run: () => setState((s) => ({ ...s, firstPage: { ...s.firstPage, includeAck: false } })) }]
                      : []),
                  ]
                : undefined
            }
          />
        ) : (
          <p className="muted">Not available for this state.</p>
        )}
      </div>
    </div>
  );
}
