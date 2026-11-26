import type { MetadataRoute } from 'next';
import { getPages, pageLastModified } from '@/content';
import { SITE_URL, STATES } from '@/lib/site';
import { getRuleset } from '@/rules';

/** Last change to the state page's own text (2026-11-24: the list of prohibited-fee pages). */
const STATE_PAGE_UPDATED = '2026-11-24';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = [{ url: `${SITE_URL}/`, changeFrequency: 'monthly', priority: 0.5 }];
  for (const s of STATES.filter((x) => x.live)) {
    const rs = getRuleset(s.slug);
    entries.push({
      url: `${SITE_URL}/${s.slug}/`,
      // The checker changes with each rules version (which can be newer than the last statute check),
      // and the page with its own text (STATE_PAGE_UPDATED).
      lastModified: [rs.meta.lastVerified, rs.meta.version.slice(0, 10), STATE_PAGE_UPDATED].sort().at(-1),
      changeFrequency: 'weekly',
      priority: 1,
    });
    for (const p of getPages(s.slug).filter((x) => !x.noindex)) {
      entries.push({
        url: `${SITE_URL}/${s.slug}/${p.slug}/`,
        lastModified: pageLastModified(s.slug, p),
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }
  }
  entries.push({ url: `${SITE_URL}/about/`, lastModified: '2026-11-26', changeFrequency: 'yearly', priority: 0.3 });
  entries.push({ url: `${SITE_URL}/privacy/`, lastModified: '2026-11-19', changeFrequency: 'yearly', priority: 0.2 });
  entries.push({ url: `${SITE_URL}/terms/`, lastModified: '2026-11-18', changeFrequency: 'yearly', priority: 0.2 });
  return entries;
}
