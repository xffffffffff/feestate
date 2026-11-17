'use client';

import { useEffect, useRef, useState } from 'react';
import { printOnly } from '@/lib/printOnly';
import { SITE_URL } from '@/lib/site';
import { longDate } from '@/engine/format';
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
  const sheet = useRef<HTMLDivElement>(null);
  // Bumped by the print button; printing happens once the full list has been rendered.
  const [printRequest, setPrintRequest] = useState(0);
  useEffect(() => {
    if (printRequest > 0) printOnly(sheet.current);
  }, [printRequest]);
  const items = rs.rules.filter((r) => /\(c\)\(\d+\)$/.test(r.source));
  const needle = q.trim().toLowerCase();
  const shown = needle
    ? items.filter((r) =>
        `${r.title} ${r.summary} ${examplesFor(r.id)} ${r.source}`.toLowerCase().includes(needle),
      )
    : items;

  function printList() {
    // The printout is the whole list: clear the search first, then print once it has rendered.
    setQ('');
    setPrintRequest((n) => n + 1);
  }

  return (
    <div ref={sheet} className="banned-sheet">
      {/* Shown only on paper: what this list is and where it comes from, so a printout can be cited. */}
      <div className="only-print banned-sheet-head">
        <strong>Illinois rental fees: the application fee cap and the ten prohibited fees</strong>
        <span>
          765 ILCS 705/35(c), for residential lease agreements entered into after{' '}
          {longDate(rs.meta.statute.effectiveDate)} (owner-occupied premises with six or fewer units are exempt). Rules
          version {rs.meta.version}, checked {longDate(rs.meta.lastVerified)}. Source: {SITE_URL}/{slug}/banned-fees/.
          General information, not legal advice.
        </span>
      </div>
      <div className="btn-row no-print" style={{ marginBottom: 10 }}>
        <button type="button" className="btn secondary small" onClick={printList}>
          Print this list (one page)
        </button>
      </div>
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
              <th>What the section says</th>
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
