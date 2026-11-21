import { longDate, money, STATUS_LABEL, whenCharged } from './format';
import type { Applicability, FeeInput, FeeResult, Intake, Ruleset, Status } from './types';
import { STATUS_ORDER } from './types';

export interface Summary {
  total: number;
  counts: Record<Status, number>;
  /** e.g. "2 to remove · 1 to verify · 3 to disclose · 1 unclear · 1 with no issue found" */
  headline: string;
  parts: { status: Status; count: number; label: string }[];
}

const PART_LABEL: Record<Status, (n: number) => string> = {
  prohibited: (n) => `${n} to remove`,
  conditional: (n) => `${n} over a limit — to verify`,
  disclose: (n) => `${n} to disclose or act on`,
  unknown: (n) => `${n} we could not check`,
  clear: (n) => `${n} with no issue found`,
};

export function summarize(results: FeeResult[]): Summary {
  const counts: Record<Status, number> = {
    prohibited: 0,
    conditional: 0,
    disclose: 0,
    unknown: 0,
    clear: 0,
  };
  for (const r of results) counts[r.status] += 1;
  const parts = STATUS_ORDER.filter((s) => counts[s] > 0).map((s) => ({
    status: s,
    count: counts[s],
    label: PART_LABEL[s](counts[s]),
  }));
  return {
    total: results.length,
    counts,
    parts,
    headline: parts.length ? parts.map((p) => p.label).join(' · ') : 'No fees entered yet',
  };
}

const LOCATION_LABEL = {
  chicago: 'Chicago',
  cook: 'Cook County (outside Chicago)',
  other_il: 'Elsewhere in Illinois',
} as const;

/** Plain-text report for the clipboard. Mirrors what the report screen shows. */
export function buildReportText(args: {
  intake: Intake;
  applicability: Applicability;
  fees: FeeInput[];
  results: FeeResult[];
  rs: Ruleset;
  generatedOn: string;
}): string {
  const { intake, applicability, fees, results, rs, generatedOn } = args;
  const s = summarize(results);
  const lines: string[] = [];
  lines.push(`${rs.meta.stateName} rental fee check — ${rs.meta.statute.citation}`);
  lines.push(`Generated ${longDate(generatedOn)} · rules version ${rs.meta.version} · last verified ${longDate(rs.meta.lastVerified)}`);
  lines.push('');
  lines.push(`Property location: ${intake.location ? LOCATION_LABEL[intake.location] : 'not stated'}`);
  lines.push(`Applicability: ${applicability.headline}`);
  if (applicability.outcome === 'exempt' || applicability.outcome === 'not_yet_covered') {
    lines.push('Checked anyway: the results below show what would apply if the section covered this lease.');
  } else if (applicability.outcome === 'boundary') {
    lines.push('Checked as if the section applies (the cautious course for a lease entered into on the effective date).');
  } else if (applicability.outcome === 'unsure') {
    lines.push('Checked as if the section applies; whether it covers this lease is not settled yet.');
  }
  lines.push('');
  lines.push(`Summary: ${s.headline}`);
  lines.push('');

  const byId = new Map(fees.map((f) => [f.id, f]));
  const ordered = [...results].sort(
    (a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status),
  );
  ordered.forEach((r, i) => {
    const fee = byId.get(r.feeId);
    const name = fee?.name.trim() || 'Unnamed fee';
    const amount = fee ? `${money(fee.amount)}, ${whenCharged(fee)}` : '';
    lines.push(`${i + 1}. ${name} (${amount})`);
    lines.push(`   Status: ${STATUS_LABEL[r.status]} — ${r.headline}`);
    if (r.qualifier) lines.push(`   ${r.qualifier}`);
    lines.push(`   Why: ${r.explanation}`);
    if (r.citations.length) lines.push(`   Basis: ${r.citations.join('; ')}`);
    r.actions.forEach((a) => lines.push(`   To do: ${a}`));
    r.confirm.forEach((c) => lines.push(`   Confirm yourself: ${c}`));
    r.notes.forEach((n) => lines.push(`   Note: ${n}`));
    if (r.disclosureText && r.status !== 'prohibited') {
      lines.push(`   Disclosure line: ${r.disclosureText}`);
    }
    lines.push('');
  });

  lines.push(
    'This is a self-check against the enacted text of the statute. It is general information, not legal advice, and it does not mean a lease complies with the law. Local ordinances are checked only where a result names one.',
  );
  return lines.join('\n');
}
