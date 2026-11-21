'use client';

import Link from 'next/link';
import {
  buildFirstPage,
  firstPageIssues,
  money,
  type FirstPageOptions,
  type PageOrder,
  type PartyInfo,
  type UtilitiesInfo,
} from '@/engine';
import type { FirstPagePolicy } from '@/rules/il/firstPagePolicy';
import { DocPreview } from '@/components/DocPreview';
import { Price } from '@/components/Price';
import { EXAMPLE_GROUPS, EXAMPLE_PARTY, EXAMPLE_UTILITIES } from '@/components/docs/examples';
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

// Example data, shown clearly marked while the visitor has no fee list of their own: ./docs/examples.ts

export function FirstPageGenerator({ slug, policy }: { slug: string; policy: FirstPagePolicy }) {
  const { rs, state, setState, loaded, groups, party, rentConflict, setRent } = useDocs(slug);
  const { utilities, firstPage: options } = state;

  // The rent is shared with the fee check (it sets the local limits): writing it here writes both.
  const setParty = (patch: Partial<PartyInfo>) => {
    const { monthlyRent, ...rest } = patch;
    if (monthlyRent !== undefined) setRent(monthlyRent);
    if (Object.keys(rest).length) setState((s) => ({ ...s, party: { ...s.party, ...rest } }));
  };
  const setUtilities = (patch: Partial<UtilitiesInfo>) => setState((s) => ({ ...s, utilities: { ...s.utilities, ...patch } }));
  const setOptions = (patch: Partial<FirstPageOptions>) => setState((s) => ({ ...s, firstPage: { ...s.firstPage, ...patch } }));

  const doc = buildFirstPage({ party, groups, utilities, options, rs, markDraft: policy.markDraft, deliveryNote: policy.deliveryNote });
  const issues = firstPageIssues({ groups, utilities, options });
  // Nothing of the visitor's own to show yet: preview an example instead of an empty page.
  const confirmedNone = groups.nonOptional.length === 0 && groups.held.length === 0 && options.noNonOptionalFees;
  const showExample =
    loaded && groups.nonOptional.length === 0 && groups.deposits.length === 0 && groups.optional.length === 0 && groups.held.length === 0 && !confirmedNone;
  // Ways to bring an overlong page back onto one sheet, offered next to the warning.
  const fixes = [
    ...(options.includeOptional && groups.optional.length ? [{ label: 'Leave out the optional fees', run: () => setOptions({ includeOptional: false }) }] : []),
    ...(options.includeAck ? [{ label: 'Leave out the signature lines', run: () => setOptions({ includeAck: false }) }] : []),
  ];
  const exampleDoc = buildFirstPage({
    party: EXAMPLE_PARTY,
    groups: EXAMPLE_GROUPS,
    utilities: EXAMPLE_UTILITIES,
    options: { pageOrder: options.pageOrder, includeOptional: true, includeAck: true, noNonOptionalFees: false },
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
        ) : groups.nonOptional.length === 0 && groups.held.length > 0 ? (
          <p>
            None of your non-optional fees is ready for this page yet. The fee check has not settled{' '}
            {groups.held.length === 1 ? 'one fee' : `${groups.held.length} fees`} (listed below), so{' '}
            {groups.held.length === 1 ? 'it is' : 'they are'} left out until you settle {groups.held.length === 1 ? 'it' : 'them'}.{' '}
            <Link href={`/${slug}/#checker`}>Open the fee checker</Link>.
          </p>
        ) : groups.nonOptional.length === 0 ? (
          <>
            <p>
              No non-optional fees in your fee list. <Link href={`/${slug}/#checker`}>Run the fee checker</Link> first if you
              have not: this page is built from that list.
            </p>
            {/* An empty list is not read as "no fees": the landlord has to say so. */}
            <label className="choice" style={{ marginBottom: 14 }}>
              <input
                type="checkbox"
                checked={options.noNonOptionalFees}
                onChange={(e) => setOptions({ noNonOptionalFees: e.target.checked })}
              />
              <span>
                <strong>This lease has no non-optional fees.</strong> Tick this only if, apart from rent and a refundable
                security deposit, the tenant has to pay nothing to rent the unit. The page will then say that there are none.
              </span>
            </label>
          </>
        ) : (
          <p className="muted">
            Built from the {groups.nonOptional.length} non-optional {groups.nonOptional.length === 1 ? 'fee' : 'fees'} in your fee check
            {groups.held.length ? `; ${groups.held.length} more ${groups.held.length === 1 ? 'is' : 'are'} left out until settled (listed below)` : ''}.{' '}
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
        {rentConflict ? (
          <div className="panel warn" role="status">
            <strong>Two different monthly rents</strong>
            Your fee check uses {money(rentConflict.checker)} and this page had {money(rentConflict.draft)}. The rent sets the
            local late fee and deposit limits, so the site uses one. Which is right?
            <div className="btn-row" style={{ marginTop: 8 }}>
              <button type="button" className="btn secondary small" onClick={() => setRent(rentConflict.checker)}>
                {money(rentConflict.checker)}
              </button>
              <button type="button" className="btn secondary small" onClick={() => setRent(rentConflict.draft)}>
                {money(rentConflict.draft)}
              </button>
            </div>
          </div>
        ) : null}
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
                <span className="hint" style={{ display: 'block' }}>
                  Recommended. Section 35(b) says a tenant is not liable for “a fee” left off the first page, so whether an
                  optional fee left off can be collected is not assured.
                </span>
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

        {!showExample ? <p className="hint" style={{ margin: '0 0 8px' }}>{policy.deliveryNote}</p> : null}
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
                Word version — in the {PRODUCTS.pack.name} (<Price product="pack" />)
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
        <DocPreview doc={showExample ? exampleDoc : doc} fixes={showExample ? undefined : fixes} />
      </div>
    </div>
  );
}
