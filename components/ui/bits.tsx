'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { STATUS_LABEL, type Status, type Tri } from '@/engine';

/**
 * A tick that draws itself once when it appears (globals.css, "Tick"). Decorative: whatever it marks
 * is also said in text (the add box's note, the card's "Just added"). Static under reduced motion.
 */
export function TickIcon() {
  return (
    <svg className="tick" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M3.5 8.6 6.6 11.6 12.6 4.6" pathLength={1} />
    </svg>
  );
}

export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  return <span className={`badge ${status}`}>{label ?? STATUS_LABEL[status]}</span>;
}

export function CopyButton({
  text,
  label = 'Copy',
  className = 'btn secondary small',
  onCopied,
}: {
  text: string | (() => string);
  label?: string;
  className?: string;
  onCopied?: () => void;
}) {
  const [state, setState] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  async function copy() {
    const value = typeof text === 'function' ? text() : text;
    try {
      await navigator.clipboard.writeText(value);
      setState('done');
      onCopied?.();
    } catch {
      setState('failed');
    }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2200);
  }

  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {state === 'done' ? 'Copied' : state === 'failed' ? 'Copy failed — select and copy' : label}
    </button>
  );
}

/** Yes / No. Leaving it blank means "not answered / not sure". Click again to clear. */
export function YesNo({
  name,
  legend,
  hint,
  value,
  onChange,
}: {
  name: string;
  legend: ReactNode;
  hint?: ReactNode;
  value: Tri;
  onChange: (v: Tri) => void;
}) {
  return (
    <fieldset>
      <legend className="legend">{legend}</legend>
      {hint ? <p className="hint" style={{ marginBottom: 8 }}>{hint}</p> : null}
      <div className="choices inline">
        {(
          [
            [true, 'Yes'],
            [false, 'No'],
          ] as const
        ).map(([v, label]) => (
          <label className="choice" key={label}>
            <input
              type="radio"
              name={name}
              checked={value === v}
              onChange={() => onChange(v)}
              onClick={() => {
                if (value === v) onChange(null);
              }}
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Choices<T extends string>({
  name,
  legend,
  hint,
  value,
  options,
  onChange,
}: {
  name: string;
  legend: ReactNode;
  hint?: ReactNode;
  value: T | null;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset>
      <legend className="legend">{legend}</legend>
      {hint ? <p className="hint" style={{ marginBottom: 8 }}>{hint}</p> : null}
      <div className="choices">
        {options.map((o) => (
          <label className="choice" key={o.value}>
            <input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function MoneyInput({
  id,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  value: number | null;
  onChange: (v: number | null) => void;
  placeholder?: string;
}) {
  return (
    <div className="money-input">
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        placeholder={placeholder ?? '0'}
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') return onChange(null);
          const n = Number(raw);
          onChange(Number.isFinite(n) && n >= 0 ? n : null);
        }}
      />
    </div>
  );
}
