import { createElement } from 'react';
import { IL_KEY_FACTS } from './il/facts';
import { getPageReviewScope, getPages } from './index';
import { BRAND, SITE_LAUNCHED, SITE_URL } from '@/lib/site';
import { plainText } from '@/lib/plainText';
import { getRuleset } from '@/rules';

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
    '## Full text',
    '',
    `- [All guide pages as plain text](${SITE_URL}/llms-full.txt): the same pages, word for word, in one file.`,
    '',
    '## About',
    '',
    `- [About ${BRAND}](${SITE_URL}/about/): who runs the site, how content is checked, and how to report an error.`,
    '',
  ].join('\n');
}

/**
 * Every public guide page as plain text, in one file (/llms-full.txt). Built from the same page
 * components the site renders (lib/plainText.ts), so it says what the pages say and nothing more.
 * Interactive tools are left out; each page keeps its review line and dates.
 */
export function buildLlmsFullTxt(): string {
  const rs = getRuleset('il');
  const pages = getPages('il').filter((p) => !p.noindex);
  const parts = [
    `# ${BRAND}: Illinois guides, full text`,
    '',
    '> Every public guide page on the site as plain text, generated from the pages themselves at each build. General information, not legal advice. The interactive fee checker is at ' +
      `${SITE_URL}/il/.`,
    '',
    `Rules version ${rs.meta.version}; statute last checked ${rs.meta.lastVerified}. Short index: ${SITE_URL}/llms.txt`,
    '',
    '## Illinois key facts',
    '',
    ...IL_KEY_FACTS.map((f) => `- ${f}`),
    '',
  ];
  for (const p of pages) {
    const published = p.published ?? SITE_LAUNCHED;
    parts.push(
      '---',
      '',
      `# ${p.h1}`,
      '',
      `URL: ${SITE_URL}/il/${p.slug}/`,
      `Published ${published} · Updated ${p.updated} · ${getPageReviewScope('il', p.slug) ?? 'review status not recorded'}`,
      '',
      p.lede,
      '',
      plainText(createElement(p.Body)),
      '',
    );
  }
  return parts.join('\n').replace(/\n{3,}/g, '\n\n');
}
