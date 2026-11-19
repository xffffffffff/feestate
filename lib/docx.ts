import type { DocModel } from '@/engine';

// Word export. The docx library is large, so it is loaded only when a download is requested.

export async function buildDocxBlob(doc: DocModel): Promise<Blob> {
  const {
    AlignmentType, BorderStyle, Document, Packer, Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, VerticalAlign, WidthType,
  } = await import('docx');

  // Same palette as the on-screen page.
  const BRAND = '17483F';
  const BRAND_INK = '0F342D';
  const BRAND_SOFT = 'E6EFEC';
  const INK = '1B2430';
  const MUTED = '6B7480';
  const LINE = 'D9D4C8';
  const SANS = 'Calibri';
  const SERIF = 'Georgia';

  type RunOpts = { bold?: boolean; size?: number; color?: string; font?: string; caps?: boolean; spacing?: number };
  const run = (text: string, o: RunOpts = {}) =>
    new TextRun({
      text,
      font: o.font ?? SANS,
      size: o.size ?? 21,
      bold: o.bold,
      color: o.color ?? INK,
      allCaps: o.caps,
      characterSpacing: o.spacing,
    });
  const label = (text: string, color = MUTED) => run(text, { size: 15, bold: true, color, caps: true, spacing: 16 });

  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const line = (color = LINE, size = 4) => ({ style: BorderStyle.SINGLE, size, color });
  const noBorders = { top: none, bottom: none, left: none, right: none };
  const tableNoBorders = { ...noBorders, insideHorizontal: none, insideVertical: none };
  // Fixed column widths in twips: percentage widths are not honoured by every viewer.
  const PAGE_W = 12240;
  const MARGIN_X = 1150;
  const W = PAGE_W - 2 * MARGIN_X;
  const dxa = (n: number) => ({ size: Math.round(n), type: WidthType.DXA });
  const cols = (fractions: number[]) => fractions.map((f) => Math.round(W * f));
  const fixed = (fractions: number[]) => ({ width: dxa(W), layout: TableLayoutType.FIXED, columnWidths: cols(fractions) });
  const grid = { top: line(), bottom: line(), left: line(), right: line(), insideHorizontal: line(), insideVertical: line() };
  const pad = { top: 90, bottom: 90, left: 140, right: 120 };

  type Child = InstanceType<typeof Paragraph> | InstanceType<typeof Table>;
  const children: Child[] = [];
  const gap = (after = 120) => new Paragraph({ spacing: { after }, children: [] });

  if (doc.watermark) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        spacing: { after: 60 },
        children: [run(`${doc.watermark} — not final`, { bold: true, color: 'B54708', size: 18, caps: true, spacing: 20 })],
      }),
    );
  }

  for (const b of doc.blocks) {
    switch (b.t) {
      case 'title':
        if (b.kicker) children.push(new Paragraph({ spacing: { after: 60 }, children: [label(b.kicker, BRAND)] }));
        children.push(
          new Paragraph({
            spacing: { after: 100 },
            border: { bottom: { ...line(BRAND, 12), space: 8 } },
            children: [run(b.text, { bold: true, size: 40, font: SERIF })],
          }),
        );
        break;
      case 'h':
        children.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 320, after: 60 },
            border: { bottom: { ...line(BRAND, 10), space: 4 } },
            children: [label(b.text, BRAND_INK)],
          }),
        );
        break;
      case 'p':
        children.push(
          new Paragraph({
            spacing: { before: 80, after: 100 },
            children: [run(b.text, { bold: b.bold, size: b.small ? 17 : 21, color: b.small ? MUTED : INK })],
          }),
        );
        break;
      case 'list':
        b.items.forEach((item) => children.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 40 }, children: [run(item)] })));
        break;
      case 'fields': {
        // Two labelled cells per row, like a form.
        const rows: InstanceType<typeof TableRow>[] = [];
        for (let i = 0; i < b.rows.length; i += 2) {
          const pair = b.rows.slice(i, i + 2);
          const single = pair.length === 1;
          rows.push(
            new TableRow({
              children: pair.map(
                ([k, v]) =>
                  new TableCell({
                    width: dxa(single ? W : W / 2),
                    columnSpan: single ? 2 : 1,
                    margins: pad,
                    children: [new Paragraph({ spacing: { after: 20 }, children: [label(k)] }), new Paragraph({ children: [run(v, { bold: true })] })],
                  }),
              ),
            }),
          );
        }
        children.push(gap(60));
        children.push(new Table({ ...fixed([0.5, 0.5]), borders: grid, rows }));
        break;
      }
      case 'summary': {
        const share = b.items.map(() => 1 / b.items.length);
        children.push(gap(100));
        children.push(
          new Table({
            ...fixed(share),
            borders: { ...tableNoBorders, insideVertical: { style: BorderStyle.SINGLE, size: 36, color: 'FFFFFF' } },
            rows: [
              new TableRow({
                children: b.items.map(
                  ([k, v]) =>
                    new TableCell({
                      width: dxa(W / b.items.length),
                      margins: { top: 130, bottom: 130, left: 160, right: 160 },
                      shading: { type: ShadingType.CLEAR, color: 'auto', fill: BRAND_SOFT },
                      borders: noBorders,
                      children: [
                        new Paragraph({ spacing: { after: 20 }, children: [run(v, { bold: true, size: 32, font: SERIF, color: BRAND_INK })] }),
                        new Paragraph({ children: [run(k, { size: 16, color: '47515F' })] }),
                      ],
                    }),
                ),
              }),
            ],
          }),
        );
        break;
      }
      case 'callout':
        children.push(gap(180));
        children.push(
          new Table({
            ...fixed([0.16, 0.84]),
            borders: { top: line(), bottom: line(), right: line(), left: line(BRAND, 28), insideHorizontal: none, insideVertical: none },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    width: dxa(W * 0.16),
                    margins: pad,
                    verticalAlign: VerticalAlign.CENTER,
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FBFAF7' },
                    children: [new Paragraph({ children: [label(b.label, BRAND_INK)] })],
                  }),
                  new TableCell({
                    width: dxa(W * 0.84),
                    margins: pad,
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'FBFAF7' },
                    children: [new Paragraph({ children: [run(b.text)] })],
                  }),
                ],
              }),
            ],
          }),
        );
        break;
      case 'table': {
        const n = b.head.length;
        const widths = n === 3 ? [0.5, 0.18, 0.32] : n === 4 ? [0.38, 0.16, 0.26, 0.2] : b.head.map(() => 1 / n);
        const right = (i: number) => b.align?.[i] === 'r';
        const cell = (text: string, i: number, kind: 'head' | 'body' | 'foot') =>
          new TableCell({
            width: dxa(W * (widths[i] ?? 1 / n)),
            margins: { top: 70, bottom: 70, left: i === 0 ? 20 : right(i) ? 80 : 360, right: 120 },
            borders: kind === 'foot' ? { top: line(INK, 10), bottom: none, left: none, right: none } : undefined,
            children: [
              new Paragraph({
                alignment: right(i) ? AlignmentType.RIGHT : AlignmentType.LEFT,
                children: [
                  kind === 'head'
                    ? label(text)
                    : run(text, { bold: kind === 'foot' || i === 0 || right(i), color: i === n - 1 && kind === 'body' && !right(i) && i !== 0 ? '47515F' : INK }),
                ],
              }),
            ],
          });
        const rows = [
          new TableRow({ tableHeader: true, children: b.head.map((h, i) => cell(h, i, 'head')) }),
          ...b.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i, 'body')) })),
        ];
        if (b.foot) rows.push(new TableRow({ cantSplit: true, children: b.foot.map((c, i) => cell(c, i, 'foot')) }));
        children.push(new Table({ ...fixed(widths), borders: { ...tableNoBorders, insideHorizontal: line(), bottom: line() }, rows }));
        break;
      }
      case 'sign': {
        // Underscores, not paragraph borders: every viewer draws them.
        const lineCell = (text: string, share: number, chars: number) =>
          new TableCell({
            width: dxa(W * share),
            margins: { top: 0, bottom: 0, left: 20, right: 200 },
            borders: noBorders,
            children: [
              new Paragraph({ spacing: { before: 300 }, children: [run('_'.repeat(chars), { color: INK })] }),
              new Paragraph({ spacing: { before: 20 }, children: [run(text, { size: 15, color: MUTED })] }),
            ],
          });
        children.push(
          new Table({
            ...fixed([0.66, 0.34]),
            borders: tableNoBorders,
            rows: b.lines.map(
              (l) => new TableRow({ cantSplit: true, children: [lineCell(`${l} signature`, 0.66, 52), lineCell('Date', 0.34, 24)] }),
            ),
          }),
        );
        break;
      }
      case 'footer':
        children.push(
          new Paragraph({
            spacing: { before: 360 },
            border: { top: { ...line(LINE, 6), space: 8 } },
            children: [run(b.text, { size: 15, color: MUTED })],
          }),
        );
        break;
      case 'space':
        children.push(gap());
        break;
    }
  }

  const file = new Document({
    creator: 'FeeState',
    title: doc.title,
    ...(doc.deliveryNote ? { description: doc.deliveryNote } : {}),
    sections: [
      {
        properties: { page: { size: { width: PAGE_W, height: 15840 }, margin: { top: 1000, bottom: 900, left: MARGIN_X, right: MARGIN_X } } },
        children,
      },
    ],
  });
  return Packer.toBlob(file);
}

export async function downloadDocx(doc: DocModel): Promise<void> {
  const blob = await buildDocxBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${doc.filename}.docx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export { downloadText } from './download';
