import type { Frequency } from './types';

export interface FeeCandidate {
  name: string;
  amount: number;
  frequency: Frequency;
  /** The sentence or line the candidate was found in. */
  snippet: string;
}

const MONEY = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?/g;
const KEYWORD =
  /((?:[A-Za-z][A-Za-z'’/&-]*\s+){0,4}?)\b(fees?|charges?|deposits?|fines?|surcharges?|penalt(?:y|ies))\b/gi;

const LEADING_STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'for', 'and', 'or', 'to', 'pay', 'pays', 'paid', 'will', 'shall', 'must',
  'be', 'is', 'are', 'tenant', 'tenants', 'landlord', 'resident', 'residents', 'lessee', 'lessor',
  'charged', 'charge', 'charges', 'with', 'in', 'any', 'all', 'each', 'per', 'there', 'this', 'that',
  'additional', 'plus', 'also', 'agrees', 'agree', 'owe', 'owes', 'required', 'requires', 'require',
  'non-refundable', 'nonrefundable', 'refundable', 'one-time', 'monthly', 'annual', 'includes',
  'include', 'including', 'incur', 'incurs', 'collect', 'collects', 'due', 'on', 'at', 'as', 'by',
  'if', 'then', 'may', 'can', 'not', 'no', 'its', 'their', 'his', 'her', 'our', 'your', 'we', 'you',
  'it', 'from', 'which', 'when', 'after', 'before', 'equal', 'up',
]);

function splitSegments(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n+|(?<=[.;])\s+(?=[A-Z(•\-\d])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function cleanName(prefix: string, keyword: string): string {
  const words = prefix.trim().split(/\s+/).filter(Boolean);
  while (words.length && LEADING_STOPWORDS.has(words[0]!.toLowerCase())) words.shift();
  // Drop anything before a stopword in the middle ("tenant shall pay a pet fee" -> "pet")
  for (let i = words.length - 1; i >= 0; i -= 1) {
    if (LEADING_STOPWORDS.has(words[i]!.toLowerCase())) {
      words.splice(0, i + 1);
      break;
    }
  }
  const kw = keyword.toLowerCase().replace(/s$/, '').replace(/ie$/, 'y');
  const base = [...words, kw].join(' ').toLowerCase();
  return base.replace(/(^|\s)[a-z]/g, (c) => c.toUpperCase());
}

function guessFrequency(segment: string): Frequency {
  const s = segment.toLowerCase();
  if (/\b(per|a|each|every)\s+month\b|\bmonthly\b|\/\s?mo(nth)?\b/.test(s)) return 'monthly';
  if (/\b(per|a|each|every)\s+year\b|\bannual(ly)?\b|\byearly\b|\/\s?yr\b/.test(s)) return 'annual';
  if (/\b(per|each|every)\s+(occurrence|incident|request|call|visit|instance|time|day)\b|\beach time\b/.test(s)) {
    return 'per_occurrence';
  }
  return 'one_time';
}

/**
 * Find "name + dollar amount" pairs in pasted lease or listing text.
 * Runs locally. It proposes candidates only — the user confirms each one before
 * anything is checked, and a candidate is never given a status here.
 */
export function extractFeeCandidates(text: string): FeeCandidate[] {
  const out: FeeCandidate[] = [];
  const seen = new Set<string>();

  for (const segment of splitSegments(text)) {
    const keywords = [...segment.matchAll(KEYWORD)].map((m) => ({
      index: (m.index ?? 0) + (m[1]?.length ?? 0),
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      name: cleanName(m[1] ?? '', m[2] ?? ''),
    }));
    if (keywords.length === 0) continue;

    const amounts = [...segment.matchAll(MONEY)].map((m) => ({
      index: m.index ?? 0,
      value: Number(`${(m[1] ?? '0').replace(/,/g, '')}${m[2] ?? ''}`),
    }));
    if (amounts.length === 0) continue;

    const used = new Set<number>();
    for (const kw of keywords) {
      // A bare keyword ("a fee of $50") has no usable name.
      if (/^(Fee|Charge|Deposit|Fine|Surcharge|Penalty)$/.test(kw.name)) continue;
      let best = -1;
      let bestDist = Infinity;
      amounts.forEach((a, i) => {
        if (used.has(i)) return;
        const dist = a.index >= kw.end ? a.index - kw.end : kw.start - a.index + 20; // prefer amounts after the name
        if (dist < bestDist) {
          bestDist = dist;
          best = i;
        }
      });
      if (best < 0 || bestDist > 90) continue;
      used.add(best);
      const amount = amounts[best]!.value;
      const key = `${kw.name.toLowerCase()}|${amount}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        name: kw.name,
        amount,
        frequency: guessFrequency(segment),
        snippet: segment.length > 220 ? `${segment.slice(0, 217)}…` : segment,
      });
    }
  }
  return out;
}

export interface TypedFee {
  name: string;
  amount: number | null;
  /** Only set when the text says how often; never assumed. */
  frequency: Frequency | null;
}

const FREQUENCY_WORDS =
  /\b(?:(?:per|a|each|every)\s+(?:month|year|occurrence|incident|request|call|visit|instance|time|day)|monthly|annual(?:ly)?|yearly|one[-\s]?time|once|each time)\b|\/\s?(?:mo(?:nth)?|yr|year)\b/gi;

/**
 * One fee typed by hand, in whatever shape people type it: "Pet fee $35 per month",
 * "Parking - 150/mo", "$400 move-in fee", or just "Administrative fee".
 * Returns null when there is no name to work with.
 */
export function parseFeeLine(text: string): TypedFee | null {
  const line = text.replace(/\s+/g, ' ').trim();
  if (!line) return null;

  let amount: number | null = null;
  let rest = line;
  const money = /\$\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?/.exec(line) ?? /(?:^|[\s:\-–—])(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})?(?=\s*(?:\/|per\b|a\s+month|each\b|monthly|$))/i.exec(line);
  if (money) {
    amount = Number(`${money[1]!.replace(/,/g, '')}${money[2] ?? ''}`);
    rest = `${line.slice(0, money.index)} ${line.slice(money.index + money[0].length)}`;
  }

  const s = line.toLowerCase();
  let frequency: Frequency | null = null;
  if (/\bone[-\s]?time\b|\bonce\b/.test(s)) frequency = 'one_time';
  else if (/\b(per|a|each|every)\s+month\b|\bmonthly\b|\/\s?mo(nth)?\b/.test(s)) frequency = 'monthly';
  else if (/\b(per|a|each|every)\s+year\b|\bannual(ly)?\b|\byearly\b|\/\s?(yr|year)\b/.test(s)) frequency = 'annual';
  else if (/\b(per|each|every)\s+(occurrence|incident|request|call|visit|instance|time|day)\b|\beach time\b/.test(s)) frequency = 'per_occurrence';

  const name = rest
    .replace(FREQUENCY_WORDS, ' ')
    .replace(/\b(of|is|are|at|for)\s*$/i, ' ')
    .replace(/^[\s:;,.\-–—]+|[\s:;,.\-–—]+$/g, '')
    .replace(/\s+(of|is|:)\s*$/i, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s:;,.\-–—]+|[\s:;,.\-–—]+$/g, '')
    .trim();
  if (!name || !/[a-z]/i.test(name)) return null;
  return { name: name.charAt(0).toUpperCase() + name.slice(1), amount, frequency };
}

export interface FoundFee extends TypedFee {
  /** Where it came from, shown so the user can tell a fee from a false hit. */
  snippet: string;
}

/**
 * Everything that looks like a fee in a block of pasted text: "name + $amount" pairs anywhere
 * in the prose, plus short lines that read as a fee on their own ("Parking 150/mo").
 * Candidates only — the user confirms each one.
 */
export function findFeesInText(text: string): FoundFee[] {
  const found: FoundFee[] = extractFeeCandidates(text).map((c) => ({ name: c.name, amount: c.amount, frequency: c.frequency, snippet: c.snippet }));
  const seen = new Set(found.map((f) => `${f.name.toLowerCase()}|${f.amount}`));
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.length > 80) continue;
    const typed = parseFeeLine(line);
    if (!typed || typed.amount === null) continue;
    // A list entry is a short label, not a sentence; and the rent itself is not a fee.
    if (typed.name.includes(',') || typed.name.split(/\s+/).length > 5 || /\b(is|are|shall|will|due)\b/i.test(typed.name) || /^(the\s+)?(monthly\s+|base\s+)?rent\b/i.test(typed.name)) continue;
    if (found.some((f) => f.amount === typed.amount && line.toLowerCase().includes(f.name.toLowerCase()))) continue;
    const key = `${typed.name.toLowerCase()}|${typed.amount}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ ...typed, snippet: line });
  }
  return found;
}
