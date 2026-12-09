// The site's own page list for the admin console's "Page ideas" and "AI citations" reports, built at
// build time from the same page data the site renders (@site-kit/admin/engine buildInventory), then
// handed to the console as plain JSON (app/admin/page.tsx) and written to /admin/inventory.json for
// the hub. Server-only: it imports the content modules (JSX). Do not import it from a client file.

import { buildInventory, type InventoryInput, type SiteInventory, type TermIds } from '@site-kit/admin/engine';
import { getPages } from '@/content';
import { IL_ITEMS } from '@/content/il/items-data';
import { IL_ITEM_DETAIL } from '@/content/il/items-detail';
import { IL_FAQS } from '@/content/il/pages-ref';
import { vocabulary } from './vocabulary';

export const FAQ_PATH = '/il/faq/';

/**
 * Which page is *the* page for a term, by page slug. Item pages are added from IL_ITEMS (the fee
 * term ids are the item slugs). buildInventory throws on a term id the vocabulary does not have;
 * tests/ideas.test.ts checks that every slug here is a page.
 */
export const DEDICATED: Record<string, Partial<TermIds>> = {
  'hb-3564': { topics: ['law-overview', 'effective-date', 'exemption'] },
  'hb-3564-compliance': { topics: ['compliance'] },
  'banned-fees': { topics: ['law-overview'] },
  'application-fee': { items: ['application-fee'] },
  'late-fee': { items: ['late-fee'] },
  'security-deposit': { items: ['security-deposit'] },
  'admin-fee': { items: ['admin-fee'] },
  'amenity-fee': { items: ['amenity-fee'] },
  'move-in-fee': { items: ['move-in-fee'] },
  'utility-fee': { items: ['utility-fee', 'trash-fee'] },
  'pet-fee': { items: ['pet-fee'] },
  'renters-insurance': { items: ['renters-insurance'] },
  'first-page-disclosure': { topics: ['first-page'] },
  'listing-disclosure': { topics: ['listing'] },
  'chicago-rlto': { places: ['chicago'] },
  'cook-county-rtlo': { places: ['cook-county'] },
  // Not listed (2026-12-04): late-fee-calculator and cook-county-security-deposit. A query is sorted by
  // place first, then fee, so "late fee calculator" stays with /il/late-fee/ and "cook county
  // security deposit" with /il/cook-county-rtlo/; neither page owns a term of its own.
  'compliance-checklist': { topics: ['checklist'] },
  'rental-fee-glossary': { topics: ['glossary'] },
  'landlord-pack': { topics: ['lease-template'] },
  tenants: { audiences: ['tenants'], topics: ['penalty'] },
  portfolio: { audiences: ['property-managers'] },
};

export function siteInventory(): SiteInventory {
  const items = new Map(IL_ITEMS.map((i) => [i.slug, i]));
  const pages: InventoryInput[] = getPages('il').map((p) => {
    const item = items.get(p.slug);
    const questions =
      p.slug === 'faq' ? IL_FAQS.map((f) => f.q) : item ? (IL_ITEM_DETAIL[item.ruleId]?.faq ?? []).map((f) => f.q) : [];
    const dedicated = DEDICATED[p.slug] ?? {};
    return {
      path: `/il/${p.slug}/`,
      title: p.title,
      h1: p.h1,
      group: p.group ?? 'core',
      updated: p.updated,
      noindex: Boolean(p.noindex),
      text: [p.short, p.description].join(' '),
      questions,
      dedicated: item ? { ...dedicated, items: [item.slug] } : dedicated,
    };
  });
  return buildInventory(
    vocabulary,
    [
      { path: '/', title: 'FeeState home', group: 'home' },
      // The checker itself: "start a check" is the page, not a link on it (primaryAction.skipPaths).
      { path: '/il/', title: 'Illinois rental fee checker', group: 'tool' },
      ...pages,
      { path: '/about/', title: 'About FeeState', group: 'about' },
    ],
    { faqPath: FAQ_PATH },
  );
}
