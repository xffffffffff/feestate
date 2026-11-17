import type { Ruleset, Synonym } from './types';

const cache = new Map<string, RegExp>();

function regexFor(s: Synonym): RegExp {
  let re = cache.get(s.pattern);
  if (!re) {
    re = new RegExp(s.pattern, 'i');
    cache.set(s.pattern, re);
  }
  return re;
}

/**
 * Name matching only ever produces a prompt to pick the purpose (and a caution
 * when the name and the chosen purpose disagree). It never decides a status.
 */
export function matchName(name: string, rs: Ruleset): Synonym[] {
  const n = name.trim();
  if (!n) return [];
  return rs.synonyms.filter((s) => regexFor(s).test(n));
}

/** Purpose ids suggested by the name, most specific first (order of synonyms.json, admin last). */
export function suggestedPurposes(name: string, rs: Ruleset): string[] {
  const matches = matchName(name, rs);
  const specific = matches.filter((m) => m.id !== 'admin').map((m) => m.suggestPurpose);
  const generic = matches.filter((m) => m.id === 'admin').map((m) => m.suggestPurpose);
  return [...new Set([...specific, ...generic])];
}
