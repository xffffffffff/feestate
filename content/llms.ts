import { IL_KEY_FACTS } from './il/facts';
import { getPages } from './index';
import { BRAND, SITE_URL } from '@/lib/site';

/** A short plain-text guide to the site, built from the same page data as the site itself. */
export function buildLlmsTxt(): string {
  const pages = getPages('il').filter((p) => !p.noindex);
  const line = (p: (typeof pages)[number]) => `- [${p.short}](${SITE_URL}/il/${p.slug}/): ${p.description}`;
  const section = (title: string, list: typeof pages) => [`## ${title}`, '', ...list.map(line), ''];
  const items = pages.filter((p) => p.group === 'item');
  const local = pages.filter((p) => p.group === 'local');
  const products = pages.filter((p) => p.group === 'product');
  const guides = pages.filter((p) => !['item', 'local', 'product'].includes(p.group ?? ''));
  return [
    `# ${BRAND}`,
    '',
    '> Free self-check tools and guides for landlords on state rental fee laws. Illinois is the first state covered. General information, not legal advice.',
    '',
    '## Illinois key facts',
    '',
    ...IL_KEY_FACTS.map((f) => `- ${f}`),
    '',
    '## Tools',
    '',
    `- [Illinois fee checker](${SITE_URL}/il/): list each fee, say what it pays for, and get a result with the statute section behind it.`,
    '',
    ...section('Illinois guides', guides),
    ...section('Local rules', local),
    ...section('Individual prohibited fees', items),
    ...section('Paid documents', products),
    '## About',
    '',
    `- [About ${BRAND}](${SITE_URL}/about/): who runs the site, how content is checked, and how to report an error.`,
    '',
  ].join('\n');
}
