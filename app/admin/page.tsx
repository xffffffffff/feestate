import { AdminApp } from '@/components/admin/AdminApp';

// Static shell; everything is loaded in the browser from /api/admin once Cloudflare Access has
// let the request through. Not in the sitemap, disallowed in robots.txt, noindex (layout).
export default function AdminPage() {
  return <AdminApp />;
}
