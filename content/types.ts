import type { ReactNode } from 'react';
import type { SiteVideo } from '@/lib/video';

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
  /** ISO date the page first went live; defaults to the site's launch (SITE_LAUNCHED). */
  published?: string;
  /** Questions the page answers, as shown on it, in plain text (schema.org FAQPage). */
  faqs?: { q: string; a: string }[];
  /** Laws besides the state fee section that the page is about (schema.org Legislation). */
  aboutLaws?: { name: string; identifier: string; url: string | null; jurisdiction: string }[];
  /** A video the Body shows with VideoFigure (schema.org VideoObject). */
  video?: SiteVideo;
  /** Rendered under the lede, above the byline (the pack's buy box, so the price and Buy button are in the first screen). */
  Lead?: () => ReactNode;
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
