import { siteInventory } from '@/lib/admin/inventory';
import { AdminClient } from './AdminClient';

// Static shell; everything is loaded in the browser from /api/admin once Cloudflare Access has
// let the request through. Not in the sitemap, disallowed in robots.txt, noindex (layout).
// The site's own page list for "Page ideas" and "AI citations" is built here at build time and
// passed down as JSON, so the console bundle does not carry the page bodies.
export default function AdminPage() {
  return <AdminClient inventory={siteInventory()} />;
}
