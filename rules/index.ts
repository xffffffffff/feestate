import type { Ruleset } from '@/engine/types';
import { ilRuleset } from './il';
import { IL_FIRST_PAGE_POLICY, type FirstPagePolicy } from './il/firstPagePolicy';

const RULESETS: Record<string, Ruleset> = {
  il: ilRuleset,
};

export function getRuleset(slug: string): Ruleset {
  const rs = RULESETS[slug];
  if (!rs) throw new Error(`No ruleset for state "${slug}"`);
  return rs;
}

const FIRST_PAGE_POLICIES: Record<string, FirstPagePolicy> = {
  il: IL_FIRST_PAGE_POLICY,
};

export function getFirstPagePolicy(slug: string): FirstPagePolicy {
  const p = FIRST_PAGE_POLICIES[slug];
  if (!p) throw new Error(`No first-page policy for state "${slug}"`);
  return p;
}

export function rulesetSlugs(): string[] {
  return Object.keys(RULESETS);
}
