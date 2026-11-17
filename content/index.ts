import type { ContentPage, SiteMenu } from './types';
import { ilPages } from './il';
import { ilMenu } from './il/menu';
import { reviewScope as ilReviewScope } from './il/changelog';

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

const REVIEW_SCOPE: Record<string, () => string> = {
  il: ilReviewScope,
};

/** How far legal review has got for a state's content, for the byline. */
export function getReviewScope(state: string): string | undefined {
  return REVIEW_SCOPE[state]?.();
}

export type { ContentPage, SiteMenu } from './types';
