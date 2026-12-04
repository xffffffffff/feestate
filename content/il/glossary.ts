import { HEADLINE, LEASE_TERM_HEADLINE, STATUS_LABEL, STATUS_SHORT, matchName, type Outcome, type Ruleset, type Status } from '@/engine';
import { ilRuleset } from '@/rules/il';
import { IL_FEE_NAMES } from './fee-names';
import { ilItemByRule } from './items-data';

/**
 * The fee name glossary (/il/rental-fee-glossary/), worked out from the checker's own data: which
 * kind of charge each name is sorted under (engine/names.ts over synonyms.json), what the checker
 * says about names of that kind (the synonym's prompt), the prohibited items it points to (its
 * ruleHints), and the question that decides it, with each answer's result as the checker words it
 * (purposes.json, engine HEADLINE and STATUS labels). Nothing here is written for the glossary alone,
 * except the headings below.
 */

/** Headings for each kind of name (synonyms.json ids). tests/glossary.test.ts: one for every id. */
export const KIND_TITLES: Record<string, string> = {
  application: 'Application and screening charges',
  renewal: 'Renewal and lease change charges',
  eviction: 'Notice, eviction, attorney and court charges',
  contact: 'Charges for contacting the landlord',
  admin: 'Administrative, processing and service charges',
  maintenance: 'Maintenance, repair and trip charges',
  pest: 'Pest treatment charges',
  walkthrough: 'Walk-through and inspection charges',
  deposit_movein_late: 'Deposits, move-in fees and late fees',
  amenities: 'Amenity and convenience charges',
  utilities: 'Utility charges',
};

/** Order of the sections: the checker's kinds of charge (purposes.json ids), as a lease runs. */
const SECTION_ORDER = ['application', 'renewal', 'management', 'maintenance', 'deposit_movein_late', 'amenities', 'utilities'];

/** Section anchors. */
export const SECTION_IDS: Record<string, string> = {
  application: 'application',
  renewal: 'renewal',
  management: 'management',
  maintenance: 'maintenance',
  deposit_movein_late: 'deposits-and-late-fees',
  amenities: 'amenities',
  utilities: 'utilities',
};

/** The guides for each section, beyond the pages its answers link to. */
const SECTION_GUIDES: Record<string, { href: string; label: string }[]> = {
  application: [{ href: '/il/application-fee/', label: 'The $50 application fee cap' }],
  renewal: [],
  management: [{ href: '/il/admin-fee/', label: 'Administrative fees' }],
  maintenance: [],
  deposit_movein_late: [{ href: '/il/late-fee-calculator/', label: 'Late fee calculator for Chicago and suburban Cook County' }],
  amenities: [
    { href: '/il/amenity-fee/', label: 'Amenity fees' },
    { href: '/il/pet-fee/', label: 'Pet fees and pet rent' },
  ],
  utilities: [{ href: '/il/utility-fee/', label: 'Utility charges' }],
};

/** Pages for the "Which one is it?" answers that are not about a prohibited item. */
const ANSWER_PAGES: Record<string, string> = {
  deposit: '/il/security-deposit/',
  move_in: '/il/move-in-fee/',
  late: '/il/late-fee/',
};

/** Names the checker does not sort that have a page of their own. */
export const UNSORTED_PAGES: Record<string, string> = {
  'Renters insurance charge': '/il/renters-insurance/',
};

export interface GlossaryName {
  name: string;
  id: string;
  /** Other kinds of charge the checker offers for this name (purpose labels). */
  also: string[];
}

export interface GlossaryKind {
  id: string;
  title: string;
  /** What the checker says when a fee has a name like this. */
  prompt: string;
  /** Prohibited items (or the application fee cap) this kind of name points to. */
  hints: { label: string; source: string; href: string }[];
  names: GlossaryName[];
}

export interface GlossaryAnswer {
  label: string;
  result: string;
  /** For a badge; null when the result is not one of the checker's statuses. */
  status: Extract<Status, 'prohibited' | 'disclose' | 'unknown'> | null;
  source: string | null;
  href: string | null;
}

export interface GlossarySection {
  id: string;
  purpose: string;
  label: string;
  question: string | null;
  kinds: GlossaryKind[];
  answers: GlossaryAnswer[];
  /** For a kind of charge with no follow-up question: what the checker says. */
  outcome: { result: string; note: string | null } | null;
  guides: { href: string; label: string }[];
}

export const nameId = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const short = (source: string) => source.replace('765 ILCS 705/35', '§35');

function ruleLink(rs: Ruleset, ruleId: string): { label: string; source: string; href: string } {
  const rule = rs.rules.find((r) => r.id === ruleId);
  if (!rule) throw new Error(`glossary: no rule ${ruleId}`);
  const item = ilItemByRule(ruleId);
  if (item) return { label: item.name, source: short(rule.source), href: `/il/${item.slug}/` };
  if (rule.kind === 'cap_with_exception') return { label: 'the application fee cap', source: short(rule.source), href: '/il/application-fee/' };
  throw new Error(`glossary: no page for rule ${ruleId}`);
}

function answer(rs: Ruleset, optionId: string, label: string, o: Outcome): GlossaryAnswer {
  switch (o.type) {
    case 'prohibited': {
      const l = ruleLink(rs, o.rule);
      return { label, result: STATUS_SHORT.prohibited, status: 'prohibited', source: l.source, href: l.href };
    }
    case 'application_fee_cap': {
      const rule = rs.rules.find((r) => r.id === o.rule)!;
      // The rule's first sentence: "An application fee, including background checks, may not exceed $50."
      return { label, result: rule.summary.split(/(?<=\.) /)[0]!, status: null, source: short(rule.source), href: '/il/application-fee/' };
    }
    case 'disclosure': {
      const related = o.relatedRule ? rs.rules.find((r) => r.id === o.relatedRule) : undefined;
      const item = o.relatedRule ? ilItemByRule(o.relatedRule) : undefined;
      if (related && related.kind === 'not_prohibited') {
        return { label, result: related.title, status: 'disclose', source: null, href: ANSWER_PAGES[optionId] ?? null };
      }
      return { label, result: HEADLINE.disclose, status: 'disclose', source: related ? short(related.source) : null, href: item ? `/il/${item.slug}/` : null };
    }
    case 'unknown':
      return { label, result: STATUS_LABEL.unknown, status: 'unknown', source: null, href: null };
    case 'lease_term':
      return { label, result: LEASE_TERM_HEADLINE, status: null, source: null, href: null };
  }
}

export function buildGlossary(rs: Ruleset = ilRuleset, names: string[] = IL_FEE_NAMES): { sections: GlossarySection[]; unsorted: GlossaryName[] } {
  const purposeLabel = (id: string) => rs.purposes.find((p) => p.id === id)?.label ?? id;
  // Each name under its first specific kind (the order of synonyms.json, administrative names last,
  // as engine/names.ts suggests them); the other kinds the checker offers are listed with it.
  const placed = names.map((name) => {
    const matches = matchName(name, rs);
    const primary = matches.find((m) => m.id !== 'admin') ?? matches[0];
    const purposes = [...new Set(matches.filter((m) => m.id !== 'admin').concat(matches.filter((m) => m.id === 'admin')).map((m) => m.suggestPurpose))];
    return { name, primary, also: purposes.filter((p) => p !== primary?.suggestPurpose).map(purposeLabel) };
  });

  const sections = SECTION_ORDER.map((purposeId): GlossarySection => {
    const purpose = rs.purposes.find((p) => p.id === purposeId);
    if (!purpose) throw new Error(`glossary: no purpose ${purposeId}`);
    const kinds = rs.synonyms
      .filter((s) => s.suggestPurpose === purposeId)
      .map((s) => ({
        id: s.id,
        title: KIND_TITLES[s.id] ?? s.id,
        prompt: s.prompt,
        hints: s.ruleHints.map((r) => ruleLink(rs, r)),
        names: placed.filter((p) => p.primary?.id === s.id).map((p) => ({ name: p.name, id: nameId(p.name), also: p.also })),
      }))
      .filter((k) => k.names.length > 0)
      // Specific kinds first, administrative names last (as the checker suggests them).
      .sort((a, b) => Number(a.id === 'admin') - Number(b.id === 'admin'));
    const outcome =
      purpose.options.length === 0 && purpose.outcome
        ? { result: purpose.outcome.type === 'disclosure' ? HEADLINE.disclose : STATUS_LABEL.unknown, note: purpose.outcome.type === 'disclosure' ? (purpose.outcome.note ?? null) : null }
        : null;
    return {
      id: SECTION_IDS[purposeId] ?? purposeId,
      purpose: purposeId,
      label: purpose.label,
      question: purpose.question,
      kinds,
      answers: purpose.options.map((o) => answer(rs, o.id, o.label, o.outcome)),
      outcome,
      guides: SECTION_GUIDES[purposeId] ?? [],
    };
  });

  const unsorted = placed.filter((p) => !p.primary).map((p) => ({ name: p.name, id: nameId(p.name), also: [] }));
  return { sections, unsorted };
}
