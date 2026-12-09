// How FeeState's admin console presents the site: the AdminApp props that are not data. The same
// values are in the `admin` block of server/site.config.js, which the server hands to the hub in
// GET /api/admin/manifest (site-kit docs/api/admin-api.md "console"); change both together.
// Plain data, not a 'use client' module, so tests can read it too.

import type { AdminAppProps } from '@site-kit/admin';

export const CONSOLE = {
  apiBase: '/api',
  locale: 'en-US',
  timeZone: 'America/Chicago',
  timeZoneLabel: 'Chicago time',
  ownDomain: 'feestate.com',
  // Publishers that host governments' own codes (the statute or ordinance text, not commentary):
  // counted like any cited domain in AI citations, but never a page to win.
  officialHosts: ['amlegal.com', 'municode.com', 'ecode360.com', 'codepublishing.com'],
  officialGovernment: true,
  labels: {
    monitor: 'Law monitor',
    events: {
      check_started: 'Fee check started',
      report_generated: 'Fix-it report shown',
      report_copied: 'Report copied',
      report_printed: 'Report printed',
      listing_checked: 'Listing checked',
      draft_printed: 'First page printed',
      checkout_started: 'Checkout opened',
      purchase_completed: 'Purchase completed',
    },
    flags: {
      portfolioVisible: {
        label: 'Portfolio shown on the site',
        description:
          'Controls Portfolio visibility. Set its sale availability separately. Search engines index the page only after a rebuild with PRODUCTS.portfolio.live = true.',
      },
    },
    links: {
      waitlist: { label: 'Waitlist', description: 'Shown on the report and when a product is not on sale.' },
      alerts: { label: 'Email me when the rules change', description: 'Shown on the report and the printable checklist.' },
      feedback: { label: 'Anonymous feedback', description: 'Shown on the report.' },
    },
  },
  // Starting a fee check is the site's main free action; on /il/ the checker is the page itself.
  primaryAction: {
    event: 'check_started',
    label: 'start a check',
    advice: 'Make the way into the checker easier to find on this page.',
    skipPaths: ['/il/'],
  },
  purchaseEvent: 'purchase_completed',
  trafficNote:
    'From Google Analytics. Visitors in the EEA, the UK and Switzerland are measured without cookies and may be undercounted; your own visits from a network that blocks Google are not counted at all.',
} satisfies Omit<AdminAppProps, 'inventory' | 'vocabulary'>;
