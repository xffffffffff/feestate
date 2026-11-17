'use client';

import { useEffect, useRef, useState } from 'react';
import type { DocModel } from '@/engine';

// Printable area that fits both US Letter and A4 with the page margins in globals.css
// (12mm top/bottom, 14mm sides): 7in wide, 9.9in tall, in CSS pixels.
const PRINT_HEIGHT_PX = 9.9 * 96;
const PRINT_WIDTH_IN = 7;
/** The roomy layout is kept, scaled down, as long as it does not have to shrink below this. */
const ROOMY_MIN_SCALE = 0.82;
/** Below this the text gets too small to read; a longer document is left to run onto a second page. */
const MIN_SCALE = 0.72;

/**
 * Just before the browser prints, switch the page to its print layout and measure it.
 * Roomy by default; scaled down slightly if that keeps it on one sheet; the compact layout
 * only when the roomy one would have to shrink too far. Undone after printing.
 */
/**
 * Whether the document will print on one sheet, measured in the print layout at the smallest
 * scale the printout may use. Measured on screen and undone in the same task, so nothing flashes.
 */
function fitsOneSheet(el: HTMLDivElement): boolean {
  const saved = { zoom: el.style.zoom, width: el.style.width, printing: el.classList.contains('printing'), tight: el.classList.contains('tight') };
  const set = (scale: number) => {
    el.style.zoom = String(scale);
    el.style.width = `${PRINT_WIDTH_IN / scale}in`;
  };
  el.classList.add('printing');
  el.classList.remove('tight');
  set(ROOMY_MIN_SCALE);
  let fits = el.getBoundingClientRect().height <= PRINT_HEIGHT_PX;
  if (!fits) {
    el.classList.add('tight');
    set(MIN_SCALE);
    fits = el.getBoundingClientRect().height <= PRINT_HEIGHT_PX;
  }
  el.style.zoom = saved.zoom;
  el.style.width = saved.width;
  el.classList.toggle('printing', saved.printing);
  el.classList.toggle('tight', saved.tight);
  return fits;
}

/** Re-measured whenever the document changes. `null` until measured or when not one-page. */
function useFitsOneSheet(ref: React.RefObject<HTMLDivElement | null>, onePage: boolean, doc: DocModel): boolean | null {
  const [fits, setFits] = useState<boolean | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !onePage) return setFits(null);
    const t = window.setTimeout(() => setFits(fitsOneSheet(el)), 150);
    return () => window.clearTimeout(t);
  }, [ref, onePage, doc]);
  return fits;
}

function usePrintFit(ref: React.RefObject<HTMLDivElement | null>, onePage: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const height = () => el.getBoundingClientRect().height; // visual height, zoom included
    // Scaling down also widens the page by the same factor, so the printout still spans
    // the full 7in instead of leaving an empty band on the right.
    const apply = (scale: number) => {
      el.style.zoom = scale === 1 ? '' : String(scale);
      el.style.width = scale === 1 ? '' : `${PRINT_WIDTH_IN / scale}in`;
    };
    /** Largest scale (at most 1) at which the current layout fits one sheet. */
    const solve = () => {
      let scale = 1;
      apply(scale);
      let h = height();
      if (h <= PRINT_HEIGHT_PX) return scale;
      for (let i = 0; i < 4; i += 1) {
        scale = Math.min(1, Math.floor(((scale * PRINT_HEIGHT_PX) / h) * 1000) / 1000);
        apply(scale);
        h = height();
        if (h <= PRINT_HEIGHT_PX && h > PRINT_HEIGHT_PX - 10) break;
      }
      while (h > PRINT_HEIGHT_PX && scale > 0.5) {
        scale = Math.round((scale - 0.005) * 1000) / 1000;
        apply(scale);
        h = height();
      }
      return scale;
    };
    const before = () => {
      el.classList.remove('tight');
      el.classList.add('printing');
      apply(1);
      if (!onePage) return;
      let scale = solve();
      if (scale < ROOMY_MIN_SCALE) {
        el.classList.add('tight');
        scale = solve();
      }
      if (scale < MIN_SCALE) {
        // Cannot fit one sheet without becoming unreadable: print at normal size over two.
        el.classList.remove('tight');
        apply(1);
      }
    };
    const after = () => {
      el.classList.remove('printing', 'tight');
      apply(1);
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, [ref, onePage]);
}

/**
 * Renders a document model as a printable page. `limit` shows only the first blocks (locked previews).
 * `onePage` keeps the printout on a single sheet; it defaults to on for the first-page disclosure,
 * which by its nature has to be one page.
 */
export function DocPreview({ doc, limit, onePage = doc.id === 'first-page' }: { doc: DocModel; limit?: number; onePage?: boolean }) {
  const blocks = limit ? doc.blocks.slice(0, limit) : doc.blocks;
  const ref = useRef<HTMLDivElement>(null);
  usePrintFit(ref, onePage);
  const fits = useFitsOneSheet(ref, onePage && !limit, doc);
  return (
    <>
    {fits === false ? (
      <div className="panel warn no-print" role="status" style={{ marginBottom: 12 }}>
        <strong>This page will not fit on one sheet</strong>
        Printed as it is, it runs onto a second page, and the fees must be on the first page of the
        lease. Shorten it before you use it: leave out the optional fees or the signature lines, or
        shorten long names and addresses. The Word file has the same content and needs the same fix.
      </div>
    ) : null}
    <div
      ref={ref}
      className={`paper doc ${doc.watermark ? 'has-mark' : ''} ${limit ? 'is-sample' : ''}`}
      data-mark={doc.watermark ?? undefined}
      aria-label={`${doc.title} preview`}
    >
      {blocks.map((b, i) => {
        switch (b.t) {
          case 'title':
            return (
              <header key={i} className="doc-head">
                {b.kicker ? <p className="doc-kicker">{b.kicker}</p> : null}
                <h2>{b.text}</h2>
              </header>
            );
          case 'h':
            return <h3 key={i}>{b.text}</h3>;
          case 'p':
            return (
              <p key={i} className={b.small ? 'doc-small' : undefined} style={b.bold ? { fontWeight: 700 } : undefined}>
                {b.text}
              </p>
            );
          case 'list':
            return (
              <ul key={i}>
                {b.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            );
          case 'fields':
            return (
              <dl key={i} className="doc-fields">
                {b.rows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
            );
          case 'summary':
            return (
              <div key={i} className="doc-summary">
                {b.items.map(([k, v]) => (
                  <div key={k}>
                    <span className="v">{v}</span>
                    <span className="k">{k}</span>
                  </div>
                ))}
              </div>
            );
          case 'callout':
            return (
              <div key={i} className="doc-callout">
                <strong>{b.label}</strong>
                <span>{b.text}</span>
              </div>
            );
          case 'table':
            // The wrapper lets a table scroll sideways on a phone instead of squeezing the amounts;
            // it has no effect in print or in the Word file.
            return (
              <div key={i} className="doc-table-scroll">
              <table>
                <thead>
                  <tr>
                    {b.head.map((h, ci) => (
                      <th key={h} className={b.align?.[ci] === 'r' ? 'num' : undefined}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((c, ci) => (
                        <td key={ci} className={b.align?.[ci] === 'r' ? 'num' : undefined}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {b.foot ? (
                  <tfoot>
                    <tr>
                      {b.foot.map((c, ci) => (
                        <td key={ci} className={b.align?.[ci] === 'r' ? 'num' : undefined}>
                          {c}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                ) : null}
              </table>
              </div>
            );
          case 'sign':
            return (
              <div key={i} className="doc-sign">
                {b.lines.map((l, li) => (
                  <div key={l + li} className="doc-sign-row">
                    <div>
                      <span />
                      {l} signature
                    </div>
                    <div>
                      <span />
                      Date
                    </div>
                  </div>
                ))}
              </div>
            );
          case 'footer':
            return (
              <p key={i} className="doc-footer">
                {b.text}
              </p>
            );
          case 'space':
            return <div key={i} style={{ height: 10 }} />;
        }
      })}
    </div>
    </>
  );
}
