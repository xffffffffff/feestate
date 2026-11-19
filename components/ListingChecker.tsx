'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { checkListing, contextOf, evaluateFees, type ListingReport } from '@/engine';
import { getRuleset } from '@/rules';
import { StatusBadge } from '@/components/ui/bits';
import { useCheckerState } from '@/components/checker/useCheckerState';
import { track } from '@/lib/analytics';

const SAMPLE =
  'Sunny 2BR/1BA in Oak Park, steps from the Green Line. $1,850/mo. Hardwood floors, in-unit laundry. Pet fee $35 per month. Available January 15.';

export function ListingChecker({ slug }: { slug: string }) {
  const rs = getRuleset(slug);
  const { state, loaded } = useCheckerState(slug);
  const [text, setText] = useState('');
  const [report, setReport] = useState<ListingReport | null>(null);

  const results = useMemo(
    () => evaluateFees(state.fees, contextOf(state.intake), rs),
    [state.fees, state.intake, rs],
  );
  const named = state.fees.filter((f) => f.name.trim()).length;

  function run(value = text) {
    track('listing_checked');
    setReport(checkListing(value, state.fees, results, rs));
  }

  return (
    <div className="card" id="tool">
      <h2>Listing disclosure check</h2>
      <p className="muted">
        Paste the text of your rental ad. The check runs in your browser; the text is not uploaded
        or saved.
      </p>

      <div className={`panel ${named > 0 ? 'info' : ''}`}>
        {!loaded ? (
          'Looking for a saved fee list…'
        ) : named > 0 ? (
          <>
            Comparing against the {named} {named === 1 ? 'fee' : 'fees'} from your fee check in this
            browser. Optional fees and fees the check marked as prohibited are left out. Application
            fees are not matched against the ad, so check those yourself.
          </>
        ) : (
          <>
            No fee list found in this browser. The check will still look for a utilities statement
            and any fee amounts. For a fee-by-fee comparison,{' '}
            <Link href={`/${slug}/#checker`}>run the fee checker first</Link>.
          </>
        )}
      </div>

      <div className="field">
        <label htmlFor="listing-text">Listing text</label>
        <textarea
          id="listing-text"
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setReport(null);
          }}
          placeholder="Paste your listing here"
        />
      </div>
      <div className="btn-row" style={{ marginTop: 12 }}>
        <button type="button" className="btn" disabled={!text.trim()} onClick={() => run()}>
          Check this listing
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => {
            setText(SAMPLE);
            run(SAMPLE);
          }}
        >
          Try a sample listing
        </button>
      </div>

      {report && !report.empty ? (
        <div style={{ marginTop: 22 }} aria-live="polite">
          {report.items.map((item) => (
            <article key={item.id} className={`result ${item.status}`}>
              <div className="top">
                <h3>{item.title}</h3>
                <span style={{ flex: 1 }} />
                <StatusBadge status={item.status} />
              </div>
              <p style={{ marginBottom: item.evidence ? '0.6em' : 0 }}>{item.detail}</p>
              {item.evidence ? (
                <p className="small muted" style={{ marginBottom: 0 }}>
                  Found: “{item.evidence}”
                </p>
              ) : null}
              {item.feeCheck ? (
                <p className="small" style={{ margin: '0.4em 0 0' }}>
                  Fee check: <StatusBadge status={item.feeCheck.status} /> {item.feeCheck.headline}
                </p>
              ) : null}
              <div className="basis">
                <span className="cite">{item.citation}</span>
              </div>
            </article>
          ))}
          <p className="small muted">
            A text check can only tell whether relevant wording appears. It cannot judge whether a
            disclosure is “clear and conspicuous” on the page where the ad runs, and it cannot read
            linked pages or images. It never means a listing complies with the law.
          </p>
        </div>
      ) : null}
    </div>
  );
}
