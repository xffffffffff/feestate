import { EXAMPLE_GROUPS, EXAMPLE_PARTY, EXAMPLE_UTILITIES } from '@/components/docs/examples';
import { buildFirstPage, type Block, type PageOrder } from '@/engine';
import { ilRuleset as rs } from '@/rules/il';
import { IL_FIRST_PAGE_POLICY } from '@/rules/il/firstPagePolicy';

/**
 * A few blocks of the example first-page disclosure, built by the same code as the free generator
 * from the same made-up data, so the excerpt on the home page changes when the template does:
 * the title, the recurring fees and the utilities statement.
 */
export function firstPageExcerpt(): Block[] {
  const doc = buildFirstPage({
    party: EXAMPLE_PARTY,
    groups: EXAMPLE_GROUPS,
    utilities: EXAMPLE_UTILITIES,
    options: {
      pageOrder: IL_FIRST_PAGE_POLICY.options[0]!.id as PageOrder,
      includeOptional: false,
      includeAck: false,
      noNonOptionalFees: false,
    },
    rs,
    watermark: 'EXAMPLE',
  });
  const b = doc.blocks;
  const recurring = b.findIndex((x) => x.t === 'h' && x.text.startsWith('Recurring'));
  const pick: Block[] = [b.find((x) => x.t === 'title')!];
  if (recurring >= 0) pick.push(b[recurring]!, b[recurring + 1]!);
  const utilities = b.find((x) => x.t === 'callout');
  if (utilities) pick.push(utilities);
  return pick;
}
