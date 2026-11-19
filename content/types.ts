import type { ReactNode } from 'react';

export interface ContentPage {
  slug: string;
  /** <title> and og:title */
  title: string;
  description: string;
  h1: string;
  lede: string;
  /** Label for the footer and link cards. */
  short: string;
  /** core = launch pages; item = one prohibited fee; local = ordinance pages; product = paid tools; more = other guides. */
  group?: 'core' | 'item' | 'local' | 'product' | 'more';
  /** ISO date the page was last reviewed. */
  updated: string;
  /** Rendered above the article, full width (interactive tools). */
  Tool?: () => ReactNode;
  /** When printing, show only the tool (used by the first-page draft). */
  printToolOnly?: boolean;
  /** Built and reachable, but kept out of search engines and the sitemap. */
  noindex?: boolean;
  /** The page lists its own sources, so the standard Sources section is left out. */
  ownSources?: boolean;
  Body: () => ReactNode;
}

/** Header navigation for one state: grouped guides in a dropdown, plus a few top-level links. */
export interface SiteMenu {
  guides: { title: string; items: { slug: string; label: string }[] }[];
  /** `requires`: shown only when the admin console turns that product on (runtime). */
  links: { slug: string; label: string; requires?: 'portfolio' }[];
}
