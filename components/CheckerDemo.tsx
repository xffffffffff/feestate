'use client';

import { useEffect, useRef, useState } from 'react';

export interface CheckerDemoText {
  fee: string;
  amount: string;
  frequency: string;
  /** The purpose list as the checker shows it; `chosen` is the one the cursor picks. */
  purposes: string[];
  chosen: number;
  question: string;
  options: string[];
  before: { badge: string; headline: string };
  after: { badge: string; headline: string; cite: string };
}

/**
 * A looping picture of the fee checker: a cursor picks what the fee pays for and the result
 * changes from Unclear to Prohibited. It is a drawing in HTML and CSS, not the live checker:
 * nothing in it can be focused or typed into. The whole loop is one CSS timeline (globals.css,
 * "Checker demo"), so it stays smooth while the page is busy. Paused with the button, while off
 * screen, and not run at all under reduced motion, where the finished state is shown.
 */
export function CheckerDemo({ text, label }: { text: CheckerDemoText; label: string }) {
  const [paused, setPaused] = useState(false);
  const [offscreen, setOffscreen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry!.isIntersecting), { threshold: 0.15 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="demo" ref={ref} data-paused={paused || offscreen ? '' : undefined}>
      <div className="demo-stage" role="img" aria-label={label}>
        <div className="demo-ui" aria-hidden="true">
          <div className="demo-head">
            <span className="demo-title">{text.fee}</span>
            <span className="demo-badge demo-badge-before">
              <i />
              {text.before.badge}
            </span>
            <span className="demo-badge demo-badge-after">
              <i />
              {text.after.badge}
            </span>
          </div>

          <span className="demo-label demo-at-name-l">Fee name, as written in your lease</span>
          <span className="demo-box demo-at-name">{text.fee}</span>
          <span className="demo-label demo-at-amount-l">Amount</span>
          <span className="demo-box demo-at-amount">{text.amount}</span>
          <span className="demo-label demo-at-often-l">How often</span>
          <span className="demo-box demo-select demo-at-often">{text.frequency}</span>

          <span className="demo-label demo-at-purpose-l">What does this fee pay for?</span>
          <span className="demo-box demo-select demo-at-purpose">
            <span className="demo-choose">Choose…</span>
            <span className="demo-chosen">{text.purposes[text.chosen]}</span>
          </span>

          <div className="demo-sub">
            <span className="demo-label demo-sub-q">{text.question}</span>
            {text.options.map((o, i) => (
              <span key={o} className={`demo-radio demo-radio-${i}`}>
                <span className="demo-dot">{i === 0 ? <span className="demo-dot-on" /> : null}</span>
                {i === 0 ? <span className="demo-radio-hl" /> : null}
                <span className="demo-radio-text">{o}</span>
              </span>
            ))}
          </div>

          <p className="demo-result demo-result-before">
            <strong>{text.before.headline}.</strong>
          </p>
          <p className="demo-result demo-result-after">
            <strong>{text.after.headline}.</strong> <span className="demo-cite">{text.after.cite}</span>
          </p>

          <ul className="demo-menu">
            {text.purposes.map((p, i) => (
              <li key={p} className={i === text.chosen ? 'demo-menu-pick' : undefined}>
                {i === text.chosen ? <span className="demo-menu-hl" /> : null}
                <span>{p}</span>
              </li>
            ))}
          </ul>

          <div className="demo-cursor">
            <span className="demo-ripple" />
            <svg className="demo-pointer" viewBox="0 0 24 24" width="24" height="24">
              <path d="M4 2.5v17.2l4.6-4.3 2.9 6.6 3-1.3-2.9-6.5H18L4 2.5z" fill="#17202e" stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
            </svg>
          </div>
        </div>
      </div>
      <button
        type="button"
        className="btn ghost small demo-toggle"
        aria-pressed={paused}
        onClick={() => setPaused((p) => !p)}
      >
        {paused ? 'Play the demo' : 'Pause the demo'}
      </button>
    </div>
  );
}
