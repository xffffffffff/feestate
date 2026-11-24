'use client';

import { useEffect, useState } from 'react';
import { extractFeeCandidates, findFeesInText, frequencyLabel, money, parseFeeLine, type FeeInput, type FoundFee } from '@/engine';

/**
 * One box for adding fees: type a single fee and it is added at once; paste a block of
 * lease text and the fees in it are listed for confirmation. Runs entirely in the browser;
 * the text is not stored or sent anywhere.
 */
export function AddFees({
  presets,
  onAdd,
}: {
  presets: { label: string; patch: Partial<FeeInput> }[];
  onAdd: (fees: Partial<FeeInput>[]) => void;
}) {
  const [text, setText] = useState('');
  const [found, setFound] = useState<FoundFee[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [note, setNote] = useState<string | null>(null);
  /** The chip just clicked shows "Added" for a moment. */
  const [flash, setFlash] = useState<string | null>(null);
  useEffect(() => {
    if (!flash) return;
    const t = window.setTimeout(() => setFlash(null), 1400);
    return () => window.clearTimeout(t);
  }, [flash]);

  const trimmed = text.trim();
  const isBlock = trimmed.includes('\n') || trimmed.length > 120;

  function submit() {
    if (!trimmed) return;
    setNote(null);
    if (!isBlock) {
      // A single line: more than one fee in it goes to review, otherwise add it straight away.
      const several = extractFeeCandidates(trimmed);
      if (several.length < 2) {
        const one = parseFeeLine(trimmed);
        if (!one) {
          setNote('Type the name of the fee, for example “Pet fee $35 per month”.');
          return;
        }
        onAdd([one]);
        setText('');
        setFound(null);
        setNote(`Added “${one.name}” at the top of your list, just below. Say what it pays for in its card.`);
        return;
      }
    }
    const list = findFeesInText(trimmed);
    setFound(list);
    setPicked(new Set(list.map((_, i) => i)));
    if (list.length === 0) {
      setNote('No fees found in that text. The tool looks for a fee, charge, deposit or fine next to a dollar amount. Type them one at a time instead.');
    }
  }

  return (
    <div className="card add-fees" style={{ marginBottom: 16 }}>
      <h2>List every fee you charge</h2>
      <p className="muted" style={{ marginBottom: 12 }}>
        Type a fee, or paste the fee section of your lease and the tool picks the fees out. Include one-time and recurring
        charges, and anything charged at application.
      </p>

      <label className="sr-only" htmlFor="add-fees-text">
        A fee, or lease text to search for fees
      </label>
      <textarea
        id="add-fees-text"
        value={text}
        rows={Math.min(10, Math.max(2, text.split('\n').length))}
        style={{ minHeight: 0 }}
        placeholder={'Pet fee $35 per month\n…or paste the fee section of your lease'}
        onChange={(e) => {
          setText(e.target.value);
          setFound(null);
          setNote(null);
        }}
        onKeyDown={(e) => {
          // Enter adds a single typed fee; in pasted text it stays a line break.
          if (e.key === 'Enter' && !e.shiftKey && !text.includes('\n')) {
            e.preventDefault();
            submit();
          }
        }}
      />
      <div className="btn-row" style={{ marginTop: 10 }}>
        <button type="button" className="btn" disabled={!trimmed} onClick={submit}>
          {isBlock ? 'Find fees in this text' : 'Add fee'}
        </button>
        <span className="hint">Read in your browser. Not uploaded, not saved.</span>
      </div>

      {note ? (
        <p className="hint" role="status" style={{ marginTop: 10 }}>
          {note}
        </p>
      ) : null}

      {found && found.length > 0 ? (
        <div style={{ marginTop: 14 }}>
          <p className="legend">Found {found.length} — untick anything that is not a fee</p>
          {found.map((c, i) => (
            <label className="candidate" key={`${c.name}-${c.amount}-${i}`}>
              <input
                type="checkbox"
                checked={picked.has(i)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(i);
                  else next.delete(i);
                  setPicked(next);
                }}
              />
              <span>
                <strong>{c.name}</strong> — {money(c.amount)}
                {c.frequency ? `, ${frequencyLabel(c.frequency)}` : ''}
                <q>{c.snippet}</q>
              </span>
            </label>
          ))}
          <div className="btn-row" style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn"
              disabled={picked.size === 0}
              onClick={() => {
                const chosen = found.filter((_, i) => picked.has(i));
                onAdd(chosen.map(({ name, amount, frequency }) => ({ name, amount, frequency })));
                setFound(null);
                setText('');
                setNote(`Added ${chosen.length} at the top of your list, just below. Say what each one pays for in its card.`);
              }}
            >
              Add {picked.size} to my fee list
            </button>
          </div>
        </div>
      ) : null}

      <p className="add-fees-or">Or start with a common one</p>
      <div className="chips" aria-label="Add a common fee">
        {presets.map((p) => (
          <button
            key={p.label}
            type="button"
            className={`chip${flash === p.label ? ' is-added' : ''}`}
            onClick={() => {
              onAdd([p.patch]);
              setFlash(p.label);
              setNote(`Added “${p.label}” at the top of your list, just below. Say what it pays for in its card.`);
            }}
          >
            {/* Two bars: a "+" that turns into a tick while the chip shows it was added, and back.
                The icon slot has a fixed width and the label never changes, so the chip keeps its
                width (the note above says "Added"). globals.css, "Chips". */}
            <span className="chip-icon" aria-hidden="true">
              <i className="chip-bar chip-bar-a" />
              <i className="chip-bar chip-bar-b" />
            </span>
            {p.label}
          </button>
        ))}
      </div>
    </div>
  );
}
