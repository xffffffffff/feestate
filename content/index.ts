import type { ContentPage, SiteMenu } from './types';
import { ilPages } from './il';
import { ilMenu } from './il/menu';
import { pageReviewScope as ilPageReviewScope } from './il/changelog';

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

const PAGE_REVIEW_SCOPE: Record<string, (slug: string) => string> = {
  il: ilPageReviewScope,
};

/** How far legal review has got for one page, for its byline. */
export function getPageReviewScope(state: string, slug: string): string | undefined {
  return PAGE_REVIEW_SCOPE[state]?.(slug);
}

export type { ContentPage, SiteMenu } from './types';
