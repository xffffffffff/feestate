import { extractFeeCandidates, type FeeCandidate } from './extract';
import { money } from './format';
import { STATUS_ORDER, type FeeInput, type FeeResult, type Ruleset, type Status } from './types';

export interface ListingItem {
  id: string;
  status: Status;
  title: string;
  detail: string;
  citation: string;
  /** Text found in the listing that the result is based on. */
  evidence: string | null;
  /**
   * For a fee: what the fee check says about the fee itself, shown next to what the listing says.
   * Finding the wording never clears a fee the check has not cleared.
   */
  feeCheck?: { status: Status; headline: string };
}

/** The stricter of two results (prohibited first, clear last). */
function stricter(a: Status, b: Status): Status {
  return STATUS_ORDER.indexOf(a) <= STATUS_ORDER.indexOf(b) ? a : b;
}

export interface ListingReport {
  items: ListingItem[];
  detected: FeeCandidate[];
  links: string[];
  empty: boolean;
}

const UTILITIES =
  /[^.\n]*\b(utilit(?:y|ies)|heat|water|gas|electric(?:ity)?|sewer|trash)\b[^.\n]*\b(includ(?:ed|es|ing)|not included|separate(?:ly)?|tenant pays?|tenants? (?:is |are )?responsible|paid by|landlord pays?|extra|additional|billed|metered|covered)\b[^.\n]*|[^.\n]*\b(includ(?:ed|es|ing)|not included|tenant pays?|tenants? (?:is |are )?responsible|paid by|landlord pays?)\b[^.\n]*\b(utilit(?:y|ies)|heat|water|gas|electric(?:ity)?|sewer|trash)\b[^.\n]*/i;

const LINK = /\bhttps?:\/\/[^\s)>\]]+|\bwww\.[^\s)>\]]+/gi;

const NAME_STOPWORDS = new Set(['fee', 'fees', 'charge', 'charges', 'the', 'a', 'an', 'of', 'for', 'and', 'monthly', 'one-time']);

function nameWords(name: string): string[] {
  return name
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !NAME_STOPWORDS.has(w));
}

/** Where the fee name sits in a piece of text: [start, end), or null. */
function nameSpan(name: string, haystack: string): [number, number] | null {
  const n = name.trim().toLowerCase();
  if (!n) return null;
  const at = haystack.indexOf(n);
  if (at >= 0) return [at, at + n.length];
  const words = nameWords(n);
  if (words.length === 0) return null;
  let start = Infinity;
  let end = -1;
  for (const w of words) {
    const i = haystack.indexOf(w);
    if (i < 0) return null;
    start = Math.min(start, i);
    end = Math.max(end, i + w.length);
  }
  return [start, end];
}

const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?/g;

function amountsIn(text: string): { start: number; end: number; value: number }[] {
  return [...text.matchAll(MONEY)].map((m) => ({
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
    value: Number(`${(m[1] ?? '0').replace(/,/g, '')}${m[2] ?? ''}`),
  }));
}

const same = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** Lines and sentences: a fee name and its amount have to sit in the same one. */
function segments(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n+|(?<=[.!?])\s+(?=[A-Z(•\-\d$])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type FeeMatch =
  /** The name, with this fee's amount as the closest dollar figure next to it. */
  | { kind: 'paired'; snippet: string }
  /** The name, but the closest dollar figure is a different amount (or there is none next to it). */
  | { kind: 'name_only'; snippet: string; amountElsewhere: boolean }
  | { kind: 'none' };

function snippetOf(s: string): string {
  return s.length > 220 ? `${s.slice(0, 217)}…` : s;
}

/**
 * Find a fee in the listing. Name and amount are only counted together when the amount is
 * the dollar figure closest to the name in the same line or sentence: "Parking $20, Storage $50"
 * does not show a $50 parking fee.
 */
function matchFee(fee: FeeInput, text: string): FeeMatch {
  let first: string | null = null;
  for (const seg of segments(text)) {
    const span = nameSpan(fee.name, seg.toLowerCase());
    if (!span) continue;
    first ??= seg;
    if (fee.amount === null) continue;
    const amounts = amountsIn(seg);
    let best: { value: number; dist: number } | null = null;
    for (const a of amounts) {
      const dist = a.end <= span[0] ? span[0] - a.end : a.start >= span[1] ? a.start - span[1] : 0;
      if (!best || dist < best.dist) best = { value: a.value, dist };
    }
    if (best && same(best.value, fee.amount)) return { kind: 'paired', snippet: snippetOf(seg) };
  }
  if (first === null) return { kind: 'none' };
  const amountElsewhere = fee.amount !== null && amountsIn(text).some((a) => same(a.value, fee.amount!));
  return { kind: 'name_only', snippet: snippetOf(first), amountElsewhere };
}

/**
 * Text-only check of a rental listing. It can tell whether relevant wording
 * appears — never that a listing "complies". Results use the same five states.
 */
export function checkListing(
  text: string,
  fees: FeeInput[],
  results: FeeResult[],
  rs: Ruleset,
): ListingReport {
  const trimmed = text.trim();
  const items: ListingItem[] = [];
  const listingCite = '765 ILCS 705/35(b)(1)';
  const utilCite = '765 ILCS 705/35(b)(2)';
  void rs;

  if (!trimmed) return { items, detected: [], links: [], empty: true };

  const links = [...new Set(trimmed.match(LINK) ?? [])];
  const detected = extractFeeCandidates(trimmed);

  // 1. Utilities statement
  const util = UTILITIES.exec(trimmed);
  if (util) {
    items.push({
      id: 'utilities',
      status: 'clear',
      title: 'Utilities statement found',
      detail:
        'We found wording about utilities. Read it once more and make sure it says plainly whether utilities are included in the rent.',
      citation: utilCite,
      evidence: util[0].trim(),
    });
  } else {
    items.push({
      id: 'utilities',
      status: 'disclose',
      title: 'No statement on whether rent includes utilities',
      detail:
        'The lease disclosure or the listing must say whether utilities are included in the rent. We did not find that here. Add a line such as "Rent includes water and trash; tenant pays electric and gas", or make sure the lease disclosure covers it.',
      citation: utilCite,
      evidence: null,
    });
  }

  // 2. Each non-optional fee from the checker
  const resultById = new Map(results.map((r) => [r.feeId, r]));
  const relevant = fees.filter((f) => {
    if (!f.name.trim()) return false;
    if (f.optional === true) return false;
    if (f.purpose === 'application') return false;
    return resultById.get(f.id)?.status !== 'prohibited';
  });

  for (const fee of relevant) {
    const match = matchFee(fee, trimmed);
    const label = `${fee.name.trim()} (${money(fee.amount)})`;
    const own = resultById.get(fee.id);
    const before = items.length;
    if (match.kind === 'none' && own?.status === 'conditional') {
      // Over a limit: do not suggest advertising the amount as it is.
      items.push({
        id: `fee-${fee.id}`,
        status: 'conditional',
        title: `${label} is not in the listing — and the fee check found a problem with the fee`,
        detail: `Fix the fee in the fee check first (${own.headline}). Once it is settled, disclose the corrected amount clearly in the listing or on a web page the listing links to, from the time the unit is listed.`,
        citation: listingCite,
        evidence: null,
      });
    } else if (match.kind === 'paired') {
      items.push({
        id: `fee-${fee.id}`,
        status: 'clear',
        title: `${label} appears in the listing`,
        detail:
          'We found the fee name with this amount next to it. Check that it is clear and conspicuous — not buried in fine print — and that it was there from the time the unit was listed.',
        citation: listingCite,
        evidence: match.snippet,
      });
    } else if (match.kind === 'name_only' && fee.amount === null) {
      items.push({
        id: `fee-${fee.id}`,
        status: 'unknown',
        title: `${fee.name.trim()} is mentioned — enter its amount to check the rest`,
        detail:
          'You have not entered an amount for this fee in the fee check, so we could only look for its name. Add the amount there, and make sure the listing states it next to the fee.',
        citation: listingCite,
        evidence: match.snippet,
      });
    } else if (match.kind === 'name_only' && match.amountElsewhere) {
      items.push({
        id: `fee-${fee.id}`,
        status: 'unknown',
        title: `${fee.name.trim()} and ${money(fee.amount)} both appear, but not together`,
        detail: `We found the fee name and the amount ${money(fee.amount)} in the text, but not next to each other, so we cannot tell whether that amount belongs to this fee. Put the amount right after the fee name.`,
        citation: listingCite,
        evidence: match.snippet,
      });
    } else if (match.kind === 'name_only') {
      items.push({
        id: `fee-${fee.id}`,
        status: 'disclose',
        title: `${fee.name.trim()} is mentioned, but we did not find ${money(fee.amount)}`,
        detail: 'State the amount next to the fee so the disclosure is clear.',
        citation: listingCite,
        evidence: match.snippet,
      });
    } else if (resultById.get(fee.id)?.status === 'unknown') {
      items.push({
        id: `fee-${fee.id}`,
        status: 'unknown',
        title: `${label} is not in the listing — and the fee check could not classify it yet`,
        detail:
          'Finish the fee check for this fee first. If it turns out to be allowed and non-optional, it has to be disclosed in the listing or on a page the listing links to.',
        citation: listingCite,
        evidence: null,
      });
    } else if (links.length > 0) {
      items.push({
        id: `fee-${fee.id}`,
        status: 'unknown',
        title: `${label} is not in the listing text`,
        detail: `The listing links to another page (${links[0]}). The law allows non-optional fees to be disclosed on a web page the listing links to, but this tool cannot read linked pages. Open the link and confirm the fee is shown there clearly.`,
        citation: listingCite,
        evidence: null,
      });
    } else {
      items.push({
        id: `fee-${fee.id}`,
        status: 'disclose',
        title: `${label} is not in the listing`,
        detail:
          'Non-optional fees must be disclosed clearly and conspicuously in the listing, or on a web page the listing links to, from the time the unit is listed. Add this fee and its amount.',
        citation: listingCite,
        evidence: null,
      });
    }
    // What the listing says and what the fee check says, side by side: wording that is found
    // never turns a fee the check has not cleared into a pass.
    const item = items[before];
    if (item && own) {
      item.feeCheck = { status: own.status, headline: own.headline };
      if (own.status === 'unknown' || own.status === 'conditional') {
        const was = item.status;
        item.status = stricter(item.status, own.status);
        if (was === 'clear' || match.kind !== 'none') {
          item.title = `${item.title} — the fee itself still needs attention`;
          item.detail = `${item.detail} The fee check has not cleared this fee: ${own.headline}. Settle it there before you rely on this listing.`;
        }
      }
    }
  }

  // 2b. Application fees: left out of the comparison above, but (b)(1) has no exception for them.
  const applicationFees = fees.filter(
    (f) => f.name.trim() && f.purpose === 'application' && f.optional !== true && resultById.get(f.id)?.status !== 'prohibited',
  );
  if (applicationFees.length) {
    items.push({
      id: 'application',
      status: 'unknown',
      title: `Application fee (${applicationFees.map((f) => money(f.amount)).join(', ')}): not checked in the listing`,
      detail:
        'Section 35(b)(1) has no application-fee exception. If the fee is non-optional, disclose it clearly and conspicuously in the listing or an accompanying weblink when the unit is listed.',
      citation: listingCite,
      evidence: null,
    });
  }

  // 3. No fee list to compare against
  if (relevant.length === 0) {
    if (detected.length > 0) {
      items.push({
        id: 'detected',
        status: 'unknown',
        title: `${detected.length} fee ${detected.length === 1 ? 'mention' : 'mentions'} found — compare with what you charge`,
        detail:
          'We found fee amounts in the text, but there is no fee list to compare them against. Make sure every non-optional fee you charge is in this list. Run the fee checker first for an item-by-item comparison.',
        citation: listingCite,
        evidence: detected.map((d) => `${d.name}: ${money(d.amount)}`).join(' · '),
      });
    } else {
      items.push({
        id: 'detected',
        status: 'unknown',
        title: 'No fee amounts found in the listing',
        detail:
          links.length > 0
            ? `If the unit has non-optional fees, they must be in the listing or on a page it links to. The listing links to ${links[0]}, which this tool cannot read.`
            : 'If the unit has any non-optional fees, they must be disclosed in the listing or on a web page it links to. If there are none, nothing is needed here.',
        citation: listingCite,
        evidence: null,
      });
    }
  }

  return { items, detected, links, empty: false };
}
