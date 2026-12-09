// /admin/inventory.json, written at build time for the hub at centre.windx.co.uk (site-kit
// docs/api/hub-api.md section 6). Behind the same Cloudflare Access application as /admin; the hub
// reads it with its service token.
import { siteInventory } from '@/lib/admin/inventory';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(siteInventory());
}
