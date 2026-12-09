// /admin/vocabulary.json, written at build time for the hub: the word lists, with regular
// expressions as { source, flags } (vocabularyToJson in @site-kit/admin/engine).
import { vocabularyToJson } from '@site-kit/admin/engine';
import { definition } from '@/lib/admin/vocabulary';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(vocabularyToJson(definition));
}
