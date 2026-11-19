import type { Block } from '@/engine/documents';

/**
 * The blocks of a generated document as HTML. No hooks and no 'use client': the printable preview
 * (DocPreview) and static excerpts on server-rendered pages (the home page) both use it, so an
 * excerpt always looks like the document it comes from.
 */
export function DocBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <>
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
    </>
  );
}
