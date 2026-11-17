'use client';

import Link from 'next/link';
import {
  buildFirstPage,
  emptyFee,
  firstPageIssues,
  groupFees,
  type FeeGroups,
  type FirstPageOptions,
  type PageOrder,
  type PartyInfo,
  type UtilitiesInfo,
} from '@/engine';
import type { FirstPagePolicy } from '@/rules/il/firstPagePolicy';
import { DocPreview } from '@/components/DocPreview';
import { Gate } from '@/components/Paywall';
import { DownloadWordButton } from '@/components/docs/DocActions';
import { useDocs } from '@/components/docs/useDocs';
import { Choices, MoneyInput } from '@/components/ui/bits';
import { track } from '@/lib/analytics';
import { PRODUCTS } from '@/lib/site';

function Text({
  id, label, value, onChange, placeholder,
}: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type="text" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export function UtilitiesFields({ value, onChange }: { value: UtilitiesInfo; onChange: (patch: Partial<UtilitiesInfo>) => void }) {
  return (
    <>
      <Choices<'all' | 'some' | 'none'>
        name="utilities-mode"
        legend="Are utilities included in the rent?"
        hint="The lease disclosure or the listing must say whether rent includes utilities."
        value={value.mode}
        onChange={(mode) => onChange({ mode })}
        options={[
          { value: 'all', label: 'Yes, all utilities are included' },
          { value: 'some', label: 'Some are included' },
          { value: 'none', label: 'No, the tenant pays all utilities' },
        ]}
      />
      {value.mode === 'some' || value.mode === 'none' ? (
        <div className="grid-2" style={{ marginBottom: 20 }}>
          {value.mode === 'some' ? (
            <Text id="util-inc" label="Included in rent" placeholder="e.g. water, trash" value={value.included} onChange={(included) => onChange({ included })} />
          ) : null}
          <Text id="util-pays" label="Tenant pays" placeholder="e.g. electric, gas, internet" value={value.tenantPays} onChange={(tenantPays) => onChange({ tenantPays })} />
        </div>
      ) : null}
    </>
  );
}

export function PartyFields({ value, onChange }: { value: PartyInfo; onChange: (patch: Partial<PartyInfo>) => void }) {
  return (
    <>
      <div className="grid-2" style={{ marginBottom: 14 }}>
        <Text id="p-landlord" label="Landlord" value={value.landlord} onChange={(landlord) => onChange({ landlord })} />
        <Text id="p-tenants" label="Tenant(s)" value={value.tenants} onChange={(tenants) => onChange({ tenants })} />
      </div>
      <div className="grid-3" style={{ marginBottom: 14 }}>
        <Text id="p-address" label="Property address" value={value.address} onChange={(address) => onChange({ address })} />
        <Text id="p-unit" label="Unit" value={value.unit} onChange={(unit) => onChange({ unit })} />
        <div className="field">
          <label htmlFor="p-rent">Monthly rent (optional)</label>
          <MoneyInput id="p-rent" value={value.monthlyRent} onChange={(monthlyRent) => onChange({ monthlyRent })} />
        </div>
      </div>
      <div className="grid-2" style={{ marginBottom: 22 }}>
        <Text id="p-start" label="Lease starts" placeholder="e.g. February 1, 2027" value={value.leaseStart} onChange={(leaseStart) => onChange({ leaseStart })} />
        <Text id="p-end" label="Lease ends" placeholder="e.g. January 31, 2028" value={value.leaseEnd} onChange={(leaseEnd) => onChange({ leaseEnd })} />
      </div>
    </>
  );
}

// Shown, clearly marked, while the visitor has no fee list of their own.
const EXAMPLE_FEES = [
  { ...emptyFee('ex1'), name: 'Move-in fee', amount: 350, frequency: 'one_time' as const, optional: false },
  { ...emptyFee('ex2'), name: 'Key and fob fee', amount: 75, frequency: 'one_time' as const, optional: false },
  { ...emptyFee('ex3'), name: 'Pet fee', amount: 35, frequency: 'monthly' as const, optional: false },
  { ...emptyFee('ex4'), name: 'Trash and recycling', amount: 20, frequency: 'monthly' as const, optional: false },
  { ...emptyFee('ex5'), name: 'Late fee', amount: 50, frequency: 'per_occurrence' as const, optional: false },
  { ...emptyFee('ex6'), name: 'Garage parking', amount: 150, frequency: 'monthly' as const, optional: true },
];
const EXAMPLE_GROUPS: FeeGroups = groupFees(EXAMPLE_FEES, []);
const EXAMPLE_PARTY: PartyInfo = {
  landlord: 'Example Property Management LLC',
  tenants: 'Jordan Lee and Sam Rivera',
  address: '100 Example Avenue, Springfield, IL',
  unit: '3A',
  leaseStart: 'February 1, 2027',
  leaseEnd: 'January 31, 2028',
  monthlyRent: 1450,
};
const EXAMPLE_UTILITIES: UtilitiesInfo = { mode: 'some', included: 'water, sewer', tenantPays: 'electric, gas, internet' };

export function FirstPageGenerator({ slug, policy }: { slug: string; policy: FirstPagePolicy }) {
  const { rs, state, setState, loaded, groups } = useDocs(slug);
  const { party, utilities, firstPage: options } = state;

  const setParty = (patch: Partial<PartyInfo>) => setState((s) => ({ ...s, party: { ...s.party, ...patch } }));
  const setUtilities = (patch: Partial<UtilitiesInfo>) => setState((s) => ({ ...s, utilities: { ...s.utilities, ...patch } }));
  const setOptions = (patch: Partial<FirstPageOptions>) => setState((s) => ({ ...s, firstPage: { ...s.firstPage, ...patch } }));

  const doc = buildFirstPage({ party, groups, utilities, options, rs, markDraft: policy.markDraft });
  const issues = firstPageIssues({ groups, utilities, options });
  // Nothing of the visitor's own to show yet: preview an example instead of an empty page.
  const showExample = loaded && groups.nonOptional.length === 0 && groups.optional.length === 0;
  const exampleDoc = buildFirstPage({
    party: EXAMPLE_PARTY,
    groups: EXAMPLE_GROUPS,
    utilities: EXAMPLE_UTILITIES,
    options: { pageOrder: options.pageOrder, includeOptional: true, includeAck: true },
    rs,
    watermark: 'EXAMPLE',
  });

  return (
    <div id="tool">
      <div className="card no-print">
        <h2>First-page fee disclosure generator</h2>
        <div className={`panel ${policy.status === 'pending' ? 'warn' : 'info'}`}>
          <strong>{policy.heading}</strong>
          {policy.note}
        </div>

        {!loaded ? (
          <p className="muted">Looking for a saved fee list…</p>
        ) : groups.nonOptional.length === 0 ? (
          <p>
            No non-optional fees yet. <Link href={`/${slug}/#checker`}>Run the fee checker</Link> first: this page is built from that list.
          </p>
        ) : (
          <p className="muted">
            Built from the {groups.nonOptional.length} non-optional {groups.nonOptional.length === 1 ? 'fee' : 'fees'} in your fee check.{' '}
            <Link href={`/${slug}/#checker`}>Edit the list</Link>.
          </p>
        )}

        {groups.prohibited.length > 0 ? (
          <div className="panel danger">
            <strong>Left out: {groups.prohibited.map((f) => f.name.trim()).join(', ')}</strong>
            The fee check marked {groups.prohibited.length === 1 ? 'this fee' : 'these fees'} as prohibited. Disclosing a prohibited fee does not make it allowed.
          </div>
        ) : null}

        <h3>Parties and premises</h3>
        <PartyFields value={party} onChange={setParty} />

        <UtilitiesFields value={utilities} onChange={setUtilities} />

        {policy.options.length === 1 ? (
          // Only one placement left: state it rather than offer a one-item choice.
          <fieldset>
            <legend className="legend">Where this page goes</legend>
            <p style={{ margin: '4px 0 0' }}>
              {policy.options[0]!.label}
              {policy.options[0]!.official ? <strong> — confirmed</strong> : null}
              <span className="hint" style={{ display: 'block' }}>{policy.options[0]!.basis}</span>
            </p>
          </fieldset>
        ) : (
          <Choices<PageOrder>
            name="page-order"
            legend="Where does this page go?"
            value={options.pageOrder}
            onChange={(pageOrder) => setOptions({ pageOrder })}
            options={policy.options.map((o) => ({
              value: o.id,
              label: (
                <>
                  {o.label}
                  {o.official ? <strong> — confirmed</strong> : null}
                  <span className="hint" style={{ display: 'block' }}>{o.basis}</span>
                </>
              ),
            }))}
          />
        )}

        <fieldset>
          <legend className="legend">Options</legend>
          <div className="choices">
            <label className="choice">
              <input type="checkbox" checked={options.includeOptional} onChange={(e) => setOptions({ includeOptional: e.target.checked })} />
              <span>
                Also list optional fees, in a separate labelled section
                {groups.optional.length ? ` (${groups.optional.length})` : ' (none in your list)'}
              </span>
            </label>
            <label className="choice">
              <input type="checkbox" checked={options.includeAck} onChange={(e) => setOptions({ includeAck: e.target.checked })} />
              <span>Add tenant acknowledgment and signature lines</span>
            </label>
          </div>
        </fieldset>

        {issues.length > 0 ? (
          <div className="panel warn" role="status">
            <strong>{policy.markDraft ? 'Marked DRAFT until these are settled' : 'Settle these before you use this page'}</strong>
            <ul style={{ marginTop: 6 }}>
              {issues.map((i) => (
                <li key={i}>{i}</li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="panel info" role="status">
            <strong>No open items in this document</strong>
            That covers what this generator checks. It is not a finding that the lease complies with the law.
          </div>
        )}

        <div className="btn-row">
          <button
            type="button"
            className="btn"
            disabled={showExample}
            onClick={() => {
              track('draft_printed');
              window.print();
            }}
          >
            Print or save as PDF
          </button>
          <Gate
            product="pack"
            locked={
              <Link className="btn secondary" href={`/${slug}/landlord-pack/`}>
                Word version — in the {PRODUCTS.pack.name} (${PRODUCTS.pack.price})
              </Link>
            }
          >
            <DownloadWordButton doc={doc} className="btn secondary" />
          </Gate>
        </div>
      </div>

      {showExample ? (
        <p className="hint no-print" style={{ margin: '18px 0 0' }}>
          Example with made-up names and fees, so you can see the layout. Yours replaces it as soon
          as you have a fee list.
        </p>
      ) : null}
      <div style={{ marginTop: showExample ? 8 : 20 }} className={showExample ? 'no-print' : undefined}>
        <DocPreview doc={showExample ? exampleDoc : doc} />
      </div>
    </div>
  );
}
