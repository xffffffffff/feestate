'use client';

// The site-kit console (@site-kit/admin AdminApp). The vocabulary holds regular expressions, so it
// is created on this side; the page list comes from the server component as plain JSON.
import { AdminApp, type SiteInventory } from '@site-kit/admin';
import { CONSOLE } from '@/lib/admin/console';
import { vocabulary } from '@/lib/admin/vocabulary';

export function AdminClient({ inventory }: { inventory: SiteInventory }) {
  return <AdminApp {...CONSOLE} inventory={inventory} vocabulary={vocabulary} />;
}
