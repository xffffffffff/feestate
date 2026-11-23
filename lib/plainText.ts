import { isValidElement, type ReactNode } from 'react';

// Plain text from page JSX, for structured data and llms-full.txt, so those say exactly what the
// page says. Server-only (build time). Walks elements and their children; a function component
// that renders its own content is called once, and skipped if it cannot run outside React (hooks,
// client components): its text is then simply missing, never invented.

const BLOCK = new Set(['p', 'div', 'section', 'article', 'header', 'footer', 'ul', 'ol', 'table', 'tbody', 'thead', 'tr', 'blockquote', 'figure', 'details', 'aside', 'nav']);
const SKIP = new Set(['script', 'style', 'svg', 'button', 'input', 'select', 'textarea', 'form']);

function walk(node: ReactNode, out: string[], depth: number): void {
  if (node === null || node === undefined || typeof node === 'boolean') return;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return;
  }
  if (Array.isArray(node)) {
    for (const n of node) walk(n, out, depth);
    return;
  }
  if (!isValidElement(node) || depth > 40) return;
  const props = (node.props ?? {}) as { children?: ReactNode };
  const type = node.type;
  if (typeof type === 'string') {
    // Drawings mark themselves data-nontext (components/FeeFigures.tsx): their made-up examples are
    // not page text. Their captions are outside the mark and stay.
    if (SKIP.has(type) || (props as Record<string, unknown>)['data-nontext'] !== undefined) return;
    if (/^h[1-6]$/.test(type)) {
      out.push(`\n\n${'#'.repeat(Math.min(Number(type[1]) + 1, 4))} `);
      walk(props.children, out, depth + 1);
      out.push('\n\n');
      return;
    }
    if (type === 'li') {
      out.push('\n- ');
      walk(props.children, out, depth + 1);
      out.push('\n');
      return;
    }
    if (type === 'br') {
      out.push('\n');
      return;
    }
    if (type === 'td' || type === 'th') {
      walk(props.children, out, depth + 1);
      out.push(' | ');
      return;
    }
    const block = BLOCK.has(type);
    if (block) out.push('\n\n');
    walk(props.children, out, depth + 1);
    if (block) out.push('\n\n');
    return;
  }
  if (typeof type === 'function') {
    // A component passed its text as children (Cite, Link…): that text is what shows.
    if (props.children !== undefined) {
      walk(props.children, out, depth + 1);
      return;
    }
    try {
      walk((type as (p: unknown) => ReactNode)(node.props), out, depth + 1);
    } catch {
      // Needs React to render (hooks, client component): leave it out.
    }
    return;
  }
  // Fragments and other wrappers.
  walk(props.children, out, depth + 1);
}

/** The text of a JSX tree, with blank lines between blocks and Markdown-style headings and lists. */
export function plainText(node: ReactNode): string {
  const out: string[] = [];
  walk(node, out, 0);
  return out
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/ \| \n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/^(- .*)\n\n(?=- )/gm, '$1\n')
    .trim();
}

/** One line of text, for structured data. */
export function inlineText(node: ReactNode): string {
  return plainText(node).replace(/\s+/g, ' ').replace(/^#+ /, '').trim();
}
