import { ilRuleset as rs } from '@/rules/il';

function sourceById(id: string): string | null {
  return rs.meta.sources.find((s) => s.id === id)?.url ?? null;
}

/** The official page behind a citation as the site writes it, or null when we have none on file. */
export function citationUrl(citation: string): string | null {
  if (/^(§\s?35\b|765 ILCS 705\/35\b)/.test(citation)) return sourceById('ilcs');
  if (/^765 ILCS 705\/30\b/.test(citation)) return sourceById('ilcs-30');
  if (citation.startsWith('Chicago Municipal Code')) {
    const sources = rs.local?.layers.chicago?.sources ?? [];
    const section = /§ (5-12-\d+)/.exec(citation)?.[1];
    return sources.find((s) => section && s.label.includes(`§ ${section}`))?.url ?? sources[0]?.url ?? null;
  }
  if (citation.startsWith('Cook County Code')) {
    return rs.local?.layers.cook?.sources.find((s) => s.label.startsWith('Cook County Code of Ordinances'))?.url ?? null;
  }
  return null;
}
