import type { ContentPage, SiteMenu } from './types';
import { ilPages } from './il';
import { ilMenu } from './il/menu';
import { pageIllinoisReviewDate as ilPageIllinoisReviewDate } from './il/changelog';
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

const PAGE_IL_REVIEW_DATE: Record<string, (slug: string) => string | null> = {
  il: ilPageIllinoisReviewDate,
};

/**
 * The line at the top of a content page, without its "how we check" link: the publication date,
 * and the date of the state-licensed attorney's review where it covered part of the page. What
 * each review covered is in the methodology page's table. Shared by the page and llms-full.txt.
 */
export function pageBylineText(state: string, page: ContentPage): string {
  const reviewed = PAGE_IL_REVIEW_DATE[state]?.(page.slug) ?? null;
  const review = reviewed ? ` · Reviewed in part by an Illinois-licensed attorney on ${longDate(reviewed)}` : '';
  return `Published ${longDate(page.published ?? SITE_LAUNCHED)}${review}`;
}

export type { ContentPage, SiteMenu } from './types';
