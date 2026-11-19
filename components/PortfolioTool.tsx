'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APPLICABILITY_LABEL,
  applyFeeTemplate,
  copyFeeDefinition,
  emptyFee,
  emptyProperty,
  exportProject,
  parseProject,
  portfolioCsv,
  STATUS_ORDER,
  STATUS_SHORT,
  summarizePortfolio,
  updatePropertyFee,
  updatePropertyIntake,
  type FeeInput,
  type PropertyRecord,
} from '@/engine';
import { getRuleset } from '@/rules';
import { BuyBox } from '@/components/Paywall';
import { FeeCard } from '@/components/checker/FeeCard';
import { IntakeForm } from '@/components/checker/IntakeForm';
import { newId, useCheckerState } from '@/components/checker/useCheckerState';
import { StatusBadge } from '@/components/ui/bits';
import { useEntitlement } from '@/lib/entitlements';
import { useSiteConfig } from '@/lib/siteConfig';
import { downloadText } from '@/lib/docx';
import { PORTFOLIO_INCLUDES } from '@/lib/products';


const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);
const NEEDS_ACTION = new Set(['prohibited', 'conditional', 'disclose', 'unknown']);

function usePortfolio(slug: string) {
  const key = `feestate:${slug}:portfolio:v1`;
  const [properties, setProperties] = useState<PropertyRecord[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        // Stored data goes through the same sanitising parser as an imported file.
        const parsed = parseProject(raw, slug, newId);
        if (parsed.ok) setProperties(parsed.properties);
      }
    } catch {
      // ignore
    }
    setLoaded(true);
  }, [key, slug]);
  useEffect(() => {
    if (!loaded) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(exportProject(properties, getRuleset(slug), now())));
    } catch {
      // storage full or unavailable: the workspace still works for this visit
    }
  }, [key, slug, properties, loaded]);
  return { properties, setProperties, loaded };
}

export function PortfolioTool({ slug }: { slug: string }) {
  const rs = getRuleset(slug);
  const { unlocked, loaded: entitlementLoaded } = useEntitlement('portfolio');
  const { properties, setProperties, loaded } = usePortfolio(slug);
  const single = useCheckerState(slug);
  const [openId, setOpenId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [templateSource, setTemplateSource] = useState('');
  const fileInput = useRef<HTMLInputElement>(null);

  const summary = useMemo(() => summarizePortfolio(properties, rs), [properties, rs]);
  const open = properties.find((p) => p.id === openId) ?? null;
  const openSummary = open ? summary.properties.find((s) => s.id === open.id) : undefined;

  const site = useSiteConfig();

  // A buyer keeps the workspace whatever the console shows: their access is checked first.
  if (!entitlementLoaded) return <p className="muted">Checking access…</p>;
  // Held back from everyone else until the admin console switches Portfolio on (runtime, no rebuild needed).
  if (!unlocked && site.loaded && !site.portfolioVisible) {
    return (
      <div id="tool" className="card">
        <h2>Portfolio is not available yet</h2>
        <p className="muted">
          The multi-property workspace is coming later. Until then, the free fee checker and the
          Landlord Pack cover one property at a time.
        </p>
        <div className="btn-row">
          {site.links.waitlist ? (
            <a className="btn" href={site.links.waitlist} target="_blank" rel="noopener noreferrer">
              Tell me when it is available
            </a>
          ) : null}
          <a className={site.links.waitlist ? 'btn secondary' : 'btn'} href={`/${slug}/#checker`}>
            Use the free fee checker
          </a>
        </div>
      </div>
    );
  }
  if (!unlocked && !site.loaded) return <p className="muted">Loading…</p>;
  if (!unlocked) {
    return (
      <div id="tool">
        <BuyBox product="portfolio" includes={PORTFOLIO_INCLUDES} />
      </div>
    );
  }

  const update = (id: string, patch: Partial<PropertyRecord>) =>
    setProperties((list) => list.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: now() } : p)));
  const updateFee = (id: string, feeId: string, patch: Partial<FeeInput>) =>
    setProperties((list) => list.map((p) => (p.id === id ? updatePropertyFee(p, feeId, patch, now()) : p)));

  function addProperty(seed?: Partial<PropertyRecord>) {
    const p = { ...emptyProperty(newId(), now()), ...seed };
    setProperties((list) => [...list, p]);
    setOpenId(p.id);
  }

  async function importFile(file: File) {
    const text = await file.text();
    const parsed = parseProject(text, slug, newId);
    if (!parsed.ok) return setMessage(parsed.error);
    if (properties.length > 0 && !window.confirm(`Replace the ${properties.length} properties in this browser with the ${parsed.properties.length} in the file?`)) return;
    setProperties(parsed.properties);
    setOpenId(null);
    setMessage(`Imported ${parsed.properties.length} ${parsed.properties.length === 1 ? 'property' : 'properties'}.`);
  }

  // ---------- one property ----------
  if (open && openSummary) {
    return (
      <div id="tool">
        <div className="card">
          <div className="btn-row" style={{ marginBottom: 14 }}>
            <button type="button" className="btn secondary" onClick={() => setOpenId(null)}>
              ← All properties
            </button>
            <span className="hint">
              {openSummary.open} open · {openSummary.done} done
            </span>
          </div>
          <div className="grid-3" style={{ marginBottom: 20 }}>
            <div className="field">
              <label htmlFor="pf-name">Property name</label>
              <input id="pf-name" type="text" value={open.name} placeholder="e.g. Maple Court" onChange={(e) => update(open.id, { name: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pf-units">Units</label>
              <input id="pf-units" type="text" value={open.units} onChange={(e) => update(open.id, { units: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="pf-address">Address</label>
              <input id="pf-address" type="text" value={open.address} onChange={(e) => update(open.id, { address: e.target.value })} />
            </div>
          </div>
          <IntakeForm rs={rs} intake={open.intake} idPrefix={`pf-${open.id}`} onChange={(patch) => setProperties((list) => list.map((p) => (p.id === open.id ? updatePropertyIntake(p, patch, now()) : p)))} />
          <div className={`panel ${openSummary.inScope ? 'info' : 'warn'}`} role="status" style={{ marginTop: 16 }}>
            <strong>{openSummary.applicability.headline}</strong>
            {openSummary.applicability.body.join(' ')}
            {openSummary.inScope ? null : (
              <> The fee results below are shown for reference and are not counted as open items in the portfolio.</>
            )}
            {openSummary.applicability.notes.length ? (
              <ul style={{ marginTop: 6 }}>
                {openSummary.applicability.notes.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>

        <h3>Fees</h3>
        {open.fees.map((fee, i) => {
          const result = openSummary.results[i]!;
          return (
            <div key={fee.id}>
              <FeeCard
                fee={fee}
                index={i}
                rs={rs}
                result={result}
                onChange={(patch) => updateFee(open.id, fee.id, patch)}
                onRemove={() => update(open.id, { fees: open.fees.filter((f) => f.id !== fee.id) })}
              />
              {openSummary.inScope && NEEDS_ACTION.has(result.status) ? (
                <div className="todo-row">
                  <label className="choice">
                    <input
                      type="checkbox"
                      checked={open.todos[fee.id] === 'done'}
                      onChange={(e) => update(open.id, { todos: { ...open.todos, [fee.id]: e.target.checked ? 'done' : 'open' } })}
                    />
                    <span>
                      <strong>Dealt with.</strong> {result.actions[0] ?? result.explanation}
                    </span>
                  </label>
                </div>
              ) : null}
            </div>
          );
        })}
        <div className="btn-row" style={{ marginBottom: 18 }}>
          <button type="button" className="btn secondary" onClick={() => update(open.id, { fees: [...open.fees, emptyFee(newId())] })}>
            + Add a fee
          </button>
        </div>

        <div className="card">
          <div className="field">
            <label htmlFor="pf-notes">Notes for this property</label>
            <textarea id="pf-notes" value={open.notes} style={{ minHeight: 90 }} onChange={(e) => update(open.id, { notes: e.target.value })} />
          </div>
        </div>
      </div>
    );
  }

  // ---------- portfolio ----------
  return (
    <div id="tool">
      <div className="card">
        <h2>Portfolio</h2>
        <p className="muted">
          {properties.length} {properties.length === 1 ? 'property' : 'properties'} · {summary.totalFees} fees · {summary.open} open ·{' '}
          {summary.done} done.
          {summary.outOfScope > 0
            ? ` ${summary.outOfScope} ${summary.outOfScope === 1 ? 'property is' : 'properties are'} outside §35 (exempt, or a lease entered into before the effective date) and not counted.`
            : ''}{' '}
          Everything here is stored in this browser only; use the project file to move it.
        </p>
        <div className="summary-tiles" role="list" aria-label="Portfolio summary">
          {STATUS_ORDER.map((s) => (
            <div key={s} role="listitem" className={`tile ${s} ${summary.counts[s] === 0 ? 'zero' : ''}`}>
              <div className="n">{summary.counts[s]}</div>
              <div className="l">{STATUS_SHORT[s]}</div>
            </div>
          ))}
        </div>
        <div className="btn-row" style={{ marginTop: 14 }}>
          <button type="button" className="btn" onClick={() => addProperty()}>
            + Add a property
          </button>
          {single.state.fees.length > 0 ? (
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                addProperty({
                  name: single.state.party.address || 'From the fee checker',
                  address: single.state.party.address,
                  intake: single.state.intake,
                  fees: single.state.fees.map((f) => ({ ...f, id: newId() })),
                })
              }
            >
              Add from the fee checker ({single.state.fees.length} fees)
            </button>
          ) : null}
          <button type="button" className="btn secondary" disabled={properties.length === 0} onClick={() => downloadText(`feestate-review-${today()}.csv`, portfolioCsv(properties, rs, today()), 'text/csv;charset=utf-8')}>
            Export review record (CSV)
          </button>
          <button
            type="button"
            className="btn secondary"
            disabled={properties.length === 0}
            onClick={() => downloadText(`feestate-portfolio-${today()}.json`, JSON.stringify(exportProject(properties, rs, now()), null, 2), 'application/json')}
          >
            Export project file
          </button>
          <button type="button" className="btn ghost" onClick={() => fileInput.current?.click()}>
            Import project file
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            aria-label="Project file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void importFile(f);
              e.target.value = '';
            }}
          />
        </div>
        {message ? (
          <p className="hint" role="status" style={{ marginTop: 10 }}>
            {message}
          </p>
        ) : null}
      </div>

      {!loaded ? null : properties.length === 0 ? (
        <div className="card">
          <p style={{ marginBottom: 0 }}>No properties yet. Add one, or import a project file exported from another browser.</p>
        </div>
      ) : (
        <div className="card">
          <h3>Properties</h3>
          <div className="table-scroll">
            <table className="data">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>§35</th>
                  <th>Fees</th>
                  <th>Results</th>
                  <th>Open</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {summary.properties.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <button type="button" className="linklike" onClick={() => setOpenId(s.id)}>
                        {s.name}
                      </button>
                    </td>
                    <td className="small">{APPLICABILITY_LABEL[s.applicability.outcome]}</td>
                    <td>{s.total}</td>
                    <td>
                      <span className="badges">
                        {STATUS_ORDER.filter((st) => s.counts[st] > 0).map((st) => (
                          <StatusBadge key={st} status={st} label={`${s.counts[st]} ${STATUS_SHORT[st]}`} />
                        ))}
                      </span>
                    </td>
                    <td>{s.inScope ? s.open : '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => {
                          const src = properties.find((p) => p.id === s.id)!;
                          setProperties((list) => [...list, { ...src, id: newId(), name: `${s.name} (copy)`, fees: src.fees.map((f) => copyFeeDefinition(f, newId())), todos: {}, updatedAt: now() }]);
                        }}
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        className="btn ghost small"
                        onClick={() => {
                          if (window.confirm(`Delete "${s.name}"?`)) setProperties((list) => list.filter((p) => p.id !== s.id));
                        }}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {properties.length > 1 ? (
            <div className="btn-row" style={{ marginTop: 14 }}>
              <label htmlFor="pf-template" className="legend">
                Use one fee list everywhere:
              </label>
              <select id="pf-template" style={{ width: 'auto' }} value={templateSource} onChange={(e) => setTemplateSource(e.target.value)}>
                <option value="">Choose a property…</option>
                {summary.properties.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn secondary"
                disabled={!templateSource}
                onClick={() => {
                  const targets = properties.filter((p) => p.id !== templateSource).map((p) => p.id);
                  if (!window.confirm(`Replace the fee lists of ${targets.length} other ${targets.length === 1 ? 'property' : 'properties'}? Their to-dos are reset.`)) return;
                  setProperties((list) => applyFeeTemplate(list, templateSource, targets, newId, now()));
                  setMessage('Fee list applied. Location and lease answers of each property were kept. Whether each fee is on that property’s lease first page and listing, and the application-fee receipt answers, were cleared: answer them per property.');
                }}
              >
                Apply to all others
              </button>
            </div>
          ) : null}
        </div>
      )}

      {summary.issues.length > 0 ? (
        <div className="card">
          <h3>Same problem, several properties</h3>
          <p className="muted small">Worst first. Fix the fee once, then apply the list to the others.</p>
          {summary.issues.slice(0, 30).map((g) => (
            <article key={g.key} className={`result ${g.status}`} style={{ boxShadow: 'none' }}>
              <div className="top">
                <h3>{g.name}</h3>
                <span className="amount">
                  {g.properties.length} {g.properties.length === 1 ? 'property' : 'properties'} · {g.open} open
                </span>
                <span style={{ flex: 1 }} />
                <StatusBadge status={g.status} />
              </div>
              <p style={{ marginBottom: 6 }}>{g.headline}</p>
              <p className="small muted" style={{ marginBottom: 0 }}>
                {g.properties.join(' · ')}
              </p>
              <div className="basis">
                {g.citations.map((c) => (
                  <span className="cite" key={c}>
                    {c}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      ) : null}
    </div>
  );
}
