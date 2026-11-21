'use client';

import { useRef } from 'react';
import { printOnly } from '@/lib/printOnly';
import Link from 'next/link';
import {
  buildReportText,
  frequencyLabel,
  longDate,
  money,
  STATUS_ORDER,
  summarize,
  type Applicability,
  type FeeInput,
  type FeeResult,
  type Intake,
  type Ruleset,
  type Status,
} from '@/engine';
import { CopyButton, StatusBadge } from '@/components/ui/bits';
import { track } from '@/lib/analytics';
import { onSale, PRODUCTS } from '@/lib/site';
import { useSiteConfig } from '@/lib/siteConfig';
import { Price } from '@/components/Price';
import { useEntitlement } from '@/lib/entitlements';

const TILE_LABEL: Record<Status, string> = {
  prohibited: 'Prohibited — remove',
  conditional: 'Over a limit — verify',
  disclose: 'Disclose or act',
  unknown: 'Could not check',
  clear: 'No issue in this check',
};

function today(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function Report({
  slug,
  intake,
  applicability,
  fees,
  results,
  rs,
  onEdit,
  onReset,
}: {
  slug: string;
  intake: Intake;
  applicability: Applicability;
  fees: FeeInput[];
  results: FeeResult[];
  rs: Ruleset;
  onEdit: () => void;
  onReset: () => void;
}) {
  const summary = summarize(results);
  const byId = new Map(fees.map((f) => [f.id, f]));
  const ordered = [...results].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
  const notCovered = applicability.outcome === 'exempt' || applicability.outcome === 'not_yet_covered';
  const disclosureLines = ordered
    .filter((r) => r.disclosureText && (r.status === 'disclose' || r.status === 'clear'))
    .map((r) => r.disclosureText as string);

  const reportRef = useRef<HTMLElement>(null);
  const pack = useEntitlement('pack');
  // Form links come from the admin console (runtime), not from the build.
  const { links, portfolioVisible } = useSiteConfig();
  const WAITLIST_URL = links.waitlist;
  const ALERTS_URL = links.alerts;
  const FEEDBACK_URL = links.feedback;
  const packInfo = PRODUCTS.pack;

  return (
    <section aria-labelledby="report-title" ref={reportRef}>
      <div className="card">
        <p className="only-print small muted">
          FeeState · {rs.meta.stateName} rental fee check · generated {longDate(today())}
        </p>
        <h2 id="report-title">Your fix-it report</h2>
        <p className="muted" style={{ marginBottom: 6 }}>
          {summary.total} {summary.total === 1 ? 'fee' : 'fees'} checked against{' '}
          <span className="cite">{rs.meta.statute.citation}</span>
        </p>

        {/* Whether the section covers this lease comes first: the counts below rest on it. */}
        <div className={`panel ${notCovered ? 'warn' : 'info'}`} style={{ marginTop: 10 }}>
          <strong>{applicability.headline}</strong>
          {notCovered ? (
            <span>
              You chose to run the check anyway. The results below show what would apply if the
              section covered this lease.
            </span>
          ) : (
            <span>{applicability.body[0]}</span>
          )}
        </div>

        <div className="summary-tiles" role="list" aria-label="Summary" style={{ marginTop: 16 }}>
          {STATUS_ORDER.map((s) => (
            <div key={s} role="listitem" className={`tile ${s} ${summary.counts[s] === 0 ? 'zero' : ''}`}>
              <div className="n">{summary.counts[s]}</div>
              <div className="l">{TILE_LABEL[s]}</div>
            </div>
          ))}
        </div>

        <div className="btn-row no-print">
          <CopyButton
            className="btn"
            label="Copy report as text"
            onCopied={() => track('report_copied')}
            text={() =>
              buildReportText({ intake, applicability, fees, results, rs, generatedOn: today() })
            }
          />
          <button
            type="button"
            className="btn secondary"
            onClick={() => {
              track('report_printed');
              // Only the report: not the hero, the explanations or the product boxes around it.
              printOnly(reportRef.current);
            }}
          >
            Print or save as PDF
          </button>
          <button type="button" className="btn secondary" onClick={onEdit}>
            Edit fees
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              if (window.confirm('Clear your answers and fee list from this browser?')) onReset();
            }}
          >
            Start over
          </button>
        </div>
      </div>

      <div style={{ marginTop: 18 }}>
        {ordered.map((r) => {
          const fee = byId.get(r.feeId);
          return (
            <article key={r.feeId} className={`result ${r.status}`}>
              <div className="top">
                <h3>{fee?.name.trim() || 'Unnamed fee'}</h3>
                <span className="amount">
                  {money(fee?.amount ?? null)} · {frequencyLabel(fee?.frequency ?? null)}
                </span>
                <span style={{ flex: 1 }} />
                <StatusBadge status={r.status} />
              </div>
              <p className="headline">{r.headline}</p>
              {r.qualifier ? <p className="qualifier">{r.qualifier}</p> : null}
              <p>{r.explanation}</p>

              {r.actions.length > 0 ? (
                <>
                  <h4>What to do</h4>
                  <ul>
                    {r.actions.map((a) => (
                      <li key={a}>{a}</li>
                    ))}
                  </ul>
                </>
              ) : null}

              {r.disclosureText && r.status !== 'prohibited' ? (
                <>
                  <h4>Disclosure line you can copy</h4>
                  <div className="copyline">
                    <span>{r.disclosureText}</span>
                    <CopyButton text={r.disclosureText} />
                  </div>
                </>
              ) : null}

              {r.confirm.length > 0 ? (
                <>
                  <h4>Confirm yourself — the tool cannot verify this</h4>
                  <ul>
                    {r.confirm.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </>
              ) : null}

              {r.notes.length > 0 ? (
                <>
                  <h4>Notes</h4>
                  <ul className="small muted">
                    {r.notes.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </>
              ) : null}

              <div className="basis" aria-label="Legal basis">
                {r.citations.map((c) => (
                  <span className="cite" key={c}>
                    {c}
                  </span>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      {disclosureLines.length > 1 ? (
        <div className="card no-print">
          <h3>All disclosure lines</h3>
          <p className="muted small">
            For your listing and the fee section of the lease. Check each amount before you use it.
          </p>
          <div className="copyline" style={{ alignItems: 'flex-start' }}>
            <span style={{ whiteSpace: 'pre-wrap' }}>{disclosureLines.join('\n')}</span>
            <CopyButton text={disclosureLines.join('\n')} label="Copy all" />
          </div>
        </div>
      ) : null}

      <div className="card no-print">
        <h3>Next steps</h3>
        <ul className="link-cards">
          <li>
            <Link href={`/${slug}/listing-disclosure/#tool`}>
              <strong>Check your listing</strong>
              <span>Paste the ad text and see which fees and the utilities statement are missing.</span>
            </Link>
          </li>
          <li>
            <Link href={`/${slug}/first-page-disclosure/#tool`}>
              <strong>Generate the first-page fee disclosure</strong>
              <span>A free printable page built from the fees above.</span>
            </Link>
          </li>
          <li>
            <Link href={`/${slug}/banned-fees/`}>
              <strong>See the full prohibited list</strong>
              <span>All eleven items in (c), and what the law leaves alone.</span>
            </Link>
          </li>
          {/* The paid step that follows from this report: the same fee list as editable documents. */}
          {packInfo.live ? (
            <li>
              <Link href={`/${slug}/${packInfo.path}/${pack.unlocked ? '' : '#example'}`}>
                <strong>
                  {pack.unlocked
                    ? 'Open your Word documents'
                    : onSale()
                      ? <>Turn this list into Word documents (<Price product="pack" />)</>
                      : 'See the Word documents built from a fee list'}
                </strong>
                <span>
                  {pack.unlocked
                    ? 'First-page disclosure, lease fee addendum and wording pack, filled in from the fees above.'
                    : 'First-page disclosure, lease fee addendum and disclosure wording, filled in from the fees above. See a complete example first.'}
                </span>
              </Link>
            </li>
          ) : null}
        </ul>
        {WAITLIST_URL || FEEDBACK_URL || ALERTS_URL ? (
          <div className="btn-row" style={{ marginTop: 18 }}>
            {ALERTS_URL ? (
              <a className="btn secondary" href={ALERTS_URL} target="_blank" rel="noopener noreferrer">
                Email me when the rules change
              </a>
            ) : null}
            {WAITLIST_URL ? (
              <a className="btn secondary" href={WAITLIST_URL} target="_blank" rel="noopener noreferrer">
                {portfolioVisible ? 'Managing many units? Join the Portfolio waitlist' : 'Managing many units? Join the waitlist'}
              </a>
            ) : null}
            {FEEDBACK_URL ? (
              <a className="btn ghost" href={FEEDBACK_URL} target="_blank" rel="noopener noreferrer">
                Send anonymous feedback
              </a>
            ) : null}
          </div>
        ) : null}
        {FEEDBACK_URL ? (
          <p className="hint" style={{ marginTop: 8 }}>
            The feedback form opens on a separate site and is empty: nothing from your fee list is
            sent with it.
          </p>
        ) : null}
      </div>

      <p className="small muted" style={{ marginTop: 18 }}>
        Rules version {rs.meta.version} · last checked against the statute {longDate(rs.meta.lastVerified)}.
        This is a self-check against the enacted text of {rs.meta.statute.citation}. It is general
        information, not legal advice, and it does not mean a lease complies with the law. Results
        depend on your answers being accurate and complete. Using this tool does not create an
        attorney-client relationship. Local ordinances are checked only where a result names one.
      </p>
    </section>
  );
}
