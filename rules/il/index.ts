import type { LocalRules, Purpose, Rule, RuleMeta, Ruleset, Synonym } from '@/engine/types';
import meta from './meta.json';
import rules from './rules.json';
import purposes from './purposes.json';
import synonyms from './synonyms.json';
import local from './local.json';

export const ilRuleset: Ruleset = {
  meta: meta as RuleMeta,
  rules: rules as Rule[],
  purposes: purposes as Purpose[],
  synonyms: synonyms as Synonym[],
  local: local as LocalRules,
};
