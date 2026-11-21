import type { Frequency, Ruleset, Status } from './types';

export function money(amount: number | null): string {
  if (amount === null || Number.isNaN(amount)) return '[amount]';
  const hasCents = Math.round(amount * 100) % 100 !== 0;
  return (
    '$' +
    amount.toLocaleString('en-US', {
      minimumFractionDigits: hasCents ? 2 : 0,
      maximumFractionDigits: 2,
    })
  );
}

export const FREQUENCY_LABEL: Record<Frequency, string> = {
  one_time: 'one-time',
  monthly: 'per month',
  annual: 'per year',
  per_occurrence: 'each time it applies',
};

export function frequencyLabel(f: Frequency | null): string {
  return f ? FREQUENCY_LABEL[f] : '[how often]';
}

/** How often, with the trigger for a fee charged only when something happens: "each time it applies (rent unpaid after the 5th)". */
export function whenCharged(fee: { frequency: Frequency | null; trigger?: string }): string {
  const trigger = (fee.trigger ?? '').trim();
  return fee.frequency === 'per_occurrence' && trigger ? `${FREQUENCY_LABEL.per_occurrence} (${trigger})` : frequencyLabel(fee.frequency);
}

export const STATUS_LABEL: Record<Status, string> = {
  prohibited: 'Prohibited',
  conditional: 'Conditional — may exceed a limit',
  disclose: 'Needs disclosure or action',
  unknown: 'Not enough information',
  clear: 'No issue found in this check',
};

export const STATUS_SHORT: Record<Status, string> = {
  prohibited: 'Prohibited',
  conditional: 'Conditional',
  disclose: 'Disclose',
  unknown: 'Unclear',
  clear: 'No issue in this check',
};

/** "2027-01-01" -> "January 1, 2027" (no timezone surprises: parsed by hand). */
export function longDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return iso;
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const month = months[Number(m[2]) - 1] ?? m[2];
  return `${month} ${Number(m[3])}, ${m[1]}`;
}

export function ruleById(rs: Ruleset, id: string) {
  const rule = rs.rules.find((r) => r.id === id);
  if (!rule) throw new Error(`Unknown rule id "${id}"`);
  return rule;
}
