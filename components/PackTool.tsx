'use client';

import Link from 'next/link';
import { useState } from 'react';
import { addendumIssues, buildAddendum, buildFirstPage, buildLocalCard, buildWordingPack, firstPageIssues, wordingPackIssues, type DocModel } from '@/engine';
import { DocPreview } from '@/components/DocPreview';
import { BuyBox } from '@/components/Paywall';
import { DocActions } from '@/components/docs/DocActions';
import { useDocs } from '@/components/docs/useDocs';
import { useEntitlement } from '@/lib/entitlements';
import { getFirstPagePolicy } from '@/rules';
import { PACK_INCLUDES } from '@/lib/products';


type DocId = 'first-page' | 'addendum' | 'wording' | 'chicago' | 'cook';

export function PackTool({ slug }: { slug: string }) {
  const { rs, state, loaded, groups } = useDocs(slug);
  const { unlocked } = useEntitlement('pack');
  const [active, setActive] = useState<DocId>('first-page');
  const { party, utilities, firstPage, intake } = state;
  const rent = intake.monthlyRent ?? party.monthlyRent;

  // Open items are listed on screen above each document: the documents themselves carry no DRAFT mark.
  const docs: { id: DocId; label: string; doc: DocModel | null; issues?: string[] }[] = [
    {
      id: 'first-page',
      label: 'First-page disclosure',
      doc: buildFirstPage({ party, groups, utilities, options: firstPage, rs, markDraft: getFirstPagePolicy(slug).markDraft }),
      issues: firstPageIssues({ groups, utilities, options: firstPage }),
    },
    { id: 'addendum', label: 'Fee addendum', doc: buildAddendum({ party, groups, utilities, rs }), issues: addendumIssues({ groups, utilities, rs }) },
    { id: 'wording', label: 'Wording pack', doc: buildWordingPack({ groups, utilities, rs }), issues: wordingPackIssues({ groups, utilities }) },
    { id: 'chicago', label: 'Chicago card', doc: buildLocalCard({ rs, location: 'chicago', monthlyRent: intake.location === 'chicago' ? rent : null }) },
    { id: 'cook', label: 'Cook County card', doc: buildLocalCard({ rs, location: 'cook', monthlyRent: intake.location === 'cook' ? rent : null }) },
  ];
  const current = docs.find((d) => d.id === active) ?? docs[0]!;
  const feeCount = groups.nonOptional.length + groups.optional.length;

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

        {current.doc && feeCount > 0 && current.issues?.length ? (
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
          <p className="hint">Sample only. Download, print and copy are unlocked with the pack.</p>
        ) : null}
      </div>

      <div style={{ marginTop: 20 }} role="tabpanel" className={unlocked ? undefined : 'no-print'}>
        {current.doc ? <DocPreview doc={current.doc} limit={unlocked ? undefined : 5} /> : <p className="muted">Not available for this state.</p>}
      </div>
    </div>
  );
}
