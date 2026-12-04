// The site's own page list for the page-ideas report. Built on the server at build time
// (app/admin/page.tsx) from the same page data the site renders, then handed to the admin
// console as plain JSON, so the console bundle does not carry the page bodies.
// Server-only: it imports the content modules (JSX).

import { getPages } from '@/content';
import { IL_ITEMS } from '@/content/il/items-data';
import { IL_ITEM_DETAIL } from '@/content/il/items-detail';
import { IL_FAQS } from '@/content/il/pages-ref';
import { mentions } from './terms';
import type { InventoryPage, SiteInventory } from './types';

const none = { fees: [], topics: [], audiences: [], places: [] };

/**
 * Which page is *the* page for a term. Item pages are added from IL_ITEMS (the fee term ids are
 * the item slugs). Checked by tests/ideas.test.ts: every slug here must exist.
 */
export const DEDICATED: Record<string, Partial<InventoryPage['dedicated']>> = {
  'hb-3564': { topics: ['law-overview', 'effective-date', 'exemption'] },
  'hb-3564-compliance': { topics: ['compliance'] },
  'banned-fees': { topics: ['law-overview'] },
  'application-fee': { fees: ['application-fee'] },
  'late-fee': { fees: ['late-fee'] },
  'security-deposit': { fees: ['security-deposit'] },
  'admin-fee': { fees: ['admin-fee'] },
  'amenity-fee': { fees: ['amenity-fee'] },
  'move-in-fee': { fees: ['move-in-fee'] },
  'utility-fee': { fees: ['utility-fee', 'trash-fee'] },
  'pet-fee': { fees: ['pet-fee'] },
  'renters-insurance': { fees: ['renters-insurance'] },
  'first-page-disclosure': { topics: ['first-page'] },
  'listing-disclosure': { topics: ['listing'] },
  'chicago-rlto': { places: ['chicago'] },
  'cook-county-rtlo': { places: ['cook-county'] },
  // Not listed (2026-12-04): late-fee-calculator and cook-county-security-deposit. A query is sorted by
  // place first, then fee (ideas.ts), so "late fee calculator" stays with /il/late-fee/ and "cook county
  // security deposit" with /il/cook-county-rtlo/; neither page owns a term of its own.
  'compliance-checklist': { topics: ['checklist'] },
  'rental-fee-glossary': { topics: ['glossary'] },
  'landlord-pack': { topics: ['lease-template'] },
  tenants: { audiences: ['tenants'], topics: ['penalty'] },
  portfolio: { audiences: ['property-managers'] },
};

export function buildInventory(): SiteInventory {
  const items = new Map(IL_ITEMS.map((i) => [i.slug, i]));
  const pages: InventoryPage[] = getPages('il').map((p) => {
    const item = items.get(p.slug);
    const questions =
      p.slug === 'faq' ? IL_FAQS.map((f) => f.q) : item ? (IL_ITEM_DETAIL[item.ruleId]?.faq ?? []).map((f) => f.q) : [];
    const dedicated = { ...none, ...DEDICATED[p.slug], ...(item ? { fees: [item.slug] } : {}) };
    return {
      path: `/il/${p.slug}/`,
      title: p.title,
      h1: p.h1,
      group: p.group ?? 'core',
      updated: p.updated,
      noindex: Boolean(p.noindex),
      dedicated,
      mentions: mentions([p.title, p.h1, p.short, p.description, ...questions].join(' ')),
      questions,
    };
  });
  const extra = (path: string, title: string, group: string): InventoryPage => ({
    path,
    title,
    h1: title,
    group,
    updated: '',
    noindex: false,
    dedicated: none,
    mentions: mentions(title),
    questions: [],
  });
  return {
    builtAt: new Date().toISOString(),
    pages: [extra('/', 'FeeState home', 'home'), extra('/il/', 'Illinois rental fee checker', 'tool'), ...pages, extra('/about/', 'About FeeState', 'about')],
  };
}
