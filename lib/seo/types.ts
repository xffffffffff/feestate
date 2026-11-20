// Shapes shared by the site inventory (built on the server at build time) and the page-ideas
// engine (run in the admin console). Plain JSON, no functions.

export interface InventoryPage {
  /** Site path with a trailing slash: "/il/hb-3564/". */
  path: string;
  title: string;
  h1: string;
  group: string;
  /** ISO date the page was last reviewed (empty for pages without one). */
  updated: string;
  noindex: boolean;
  /** Terms this page is the dedicated page for (ids from lib/seo/terms.ts). */
  dedicated: { fees: string[]; topics: string[]; audiences: string[]; places: string[] };
  /** Terms the page's title, description and questions mention. */
  mentions: { fees: string[]; topics: string[]; audiences: string[]; places: string[] };
  /** Questions the page already answers (FAQ entries). */
  questions: string[];
}

export interface SiteInventory {
  builtAt: string;
  pages: InventoryPage[];
}
