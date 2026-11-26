import type { ContentPage, SiteMenu } from './types';
import { ilPages } from './il';
import { ilMenu } from './il/menu';
import { pageIllinoisReview as ilPageIllinoisReview, type PageIllinoisReview } from './il/changelog';
import { longDate } from '@/engine/format';
import { SITE_LAUNCHED } from '@/lib/site';

const PAGES: Record<string, ContentPage[]> = {
  il: ilPages,
};

export function getPages(state: string): ContentPage[] {
  return PAGES[state] ?? [];
}

export function getPage(state: string, slug: string): ContentPage | undefined {
  return getPages(state).find((p) => p.slug === slug);
}

const MENUS: Record<string, SiteMenu> = {
  il: ilMenu,
};

export function getMenu(state: string): SiteMenu | undefined {
  return MENUS[state];
}

const PAGE_IL_REVIEW: Record<string, (slug: string, published: string, updated: string) => PageIllinoisReview | null> = {
  il: (slug, published, updated) => ilPageIllinoisReview(slug, published, updated),
};

function pageReview(state: string, page: ContentPage): PageIllinoisReview | null {
  return PAGE_IL_REVIEW[state]?.(page.slug, page.published ?? SITE_LAUNCHED, page.updated) ?? null;
}

/**
 * The line at the top of a content page, without its "how we check" link: the publication date and
 * the state-licensed attorney's review. A whole-site review names the page when the page was
 * published by then, and the line says so when the page changed after it (`updated` is later).
 * What each review covered is on the methodology page. Shared by the page and llms-full.txt.
 */
export function pageBylineText(state: string, page: ContentPage): string {
  const r = pageReview(state, page);
  const review = !r
    ? ''
    : r.kind === 'whole'
      ? ` · Reviewed by an Illinois-licensed attorney on ${longDate(r.date)}${
          r.updatedAfter ? ` · Updated ${longDate(r.updatedAfter)}, after that review` : ''
        }`
      : ` · Reviewed in part by an Illinois-licensed attorney on ${longDate(r.date)}`;
  return `Published ${longDate(page.published ?? SITE_LAUNCHED)}${review}`;
}

/** Last change to what a page shows: its text (`updated`) or the review named at its top (sitemap, dateModified). */
export function pageLastModified(state: string, page: ContentPage): string {
  const r = pageReview(state, page);
  return r && r.date > page.updated ? r.date : page.updated;
}

export type { ContentPage, SiteMenu } from './types';
