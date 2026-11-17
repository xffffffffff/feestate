'use client';

import { useEffect, useState } from 'react';

/** Countdown before the effective date, "Now in effect" after it. Computed in the browser so a static page stays right. */
export function EffectiveStatus({ date }: { date: string }) {
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    const [y, m, d] = date.split('-').map(Number);
    if (!y || !m || !d) return;
    const now = new Date();
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const days = Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
    setLabel(days > 1 ? `${days} days to go` : days === 1 ? 'Takes effect tomorrow' : days === 0 ? 'Takes effect today' : 'Now in effect');
  }, [date]);
  return label ? <span className="eyebrow countdown">{label}</span> : null;
}
