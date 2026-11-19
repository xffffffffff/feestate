'use client';

import { useEffect, useState } from 'react';
import { chicagoDay, msToNextChicagoMidnight } from '@/lib/chicagoTime';

/** Days from one "YYYY-MM-DD" to another. */
function daysBetween(from: string, to: string): number {
  const [a, b] = [from, to].map((d) => {
    const [y, m, day] = d.split('-').map(Number);
    return Date.UTC(y!, m! - 1, day!);
  });
  return Math.round((b! - a!) / 86400000);
}

/** The label for a given instant: the date counts in Illinois (Chicago time), not on the visitor's clock. */
export function effectiveLabel(date: string, nowMs: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const days = daysBetween(chicagoDay(nowMs), date);
  return days > 1 ? `${days} days to go` : days === 1 ? 'Takes effect tomorrow' : days === 0 ? 'Takes effect today' : 'Now in effect';
}

/**
 * Countdown before the effective date, "Now in effect" after it. Computed in the browser so a
 * static page stays right, by the Chicago calendar, and updated at Chicago midnight and whenever
 * the tab is shown again.
 */
export function EffectiveStatus({ date }: { date: string }) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    let timer: number | undefined;
    const update = () => {
      setLabel(effectiveLabel(date, Date.now()));
      window.clearTimeout(timer);
      timer = window.setTimeout(update, msToNextChicagoMidnight(Date.now()) + 1000);
    };
    const again = () => {
      if (document.visibilityState === 'visible') update();
    };
    update();
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [date]);
  return label ? <span className="eyebrow countdown">{label}</span> : null;
}
