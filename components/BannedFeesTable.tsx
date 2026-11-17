'use client';

import { useState } from 'react';
import Link from 'next/link';
import { getRuleset } from '@/rules';
import { IL_APPLICATION_EXAMPLES, ilItemByRule } from '@/content/il/items-data';

function examplesFor(ruleId: string): string {
  if (ruleId === 'il-705-35-c-1') return IL_APPLICATION_EXAMPLES;
  return ilItemByRule(ruleId)?.examples ?? '';
}
function hrefFor(slug: string, ruleId: string): string | null {
  if (ruleId === 'il-705-35-c-1') return `/${slug}/application-fee/`;
  const item = ilItemByRule(ruleId);
  return item ? `/${slug}/${item.slug}/` : null;
}

export function BannedFeesTable({ slug }: { slug: string }) {
  const rs = getRuleset(slug);
  const [q, setQ] = useState('');
  const items = rs.rules.filter((r) => /\(c\)\(\d+\)$/.test(r.source));
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? items.filter((r) =>
        `${r.title} ${r.summary} ${examplesFor(r.id)} ${r.source}`.toLowerCase().includes(needle),
      )
    : items;

  return (
    <div>
      <div className="field no-print" style={{ maxWidth: 420, marginBottom: 14 }}>
        <label htmlFor="banned-search">Search the list</label>
        <input
          id="banned-search"
          type="text"
          placeholder="e.g. renewal, pest, hotline"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th style={{ width: 96 }}>Section</th>
              <th>What is prohibited</th>
              <th>Names it often goes by</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} id={r.source.replace(/^.*\(c\)\((\d+)\)$/, 'c-$1')}>
                <td>
                  <span className="cite">{r.source.replace('765 ILCS 705/35', '')}</span>
                </td>
                <td>
                  <strong>{hrefFor(slug, r.id) ? <Link href={hrefFor(slug, r.id)!}>{r.title}</Link> : r.title}</strong>
                  <br />
                  {r.summary}
                </td>
                <td className="muted">{examplesFor(r.id)}</td>
              </tr>
            ))}
            {shown.length === 0 ? (
              <tr>
                <td colSpan={3} className="muted">
                  Nothing on the prohibited list matches “{q}”. That does not mean the fee is
                  allowed: what counts is what the fee pays for, not its name.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
}
