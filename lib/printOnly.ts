'use client';

// Print one part of a page and nothing else (the report, a table), without a separate print page.
// Every sibling of the element and of each of its ancestors gets .print-hide (display: none in
// print) for the duration of the print dialog. Hidden with display, not visibility, so the hidden
// parts take no room and leave no blank pages behind.

const CLASS = 'print-hide';

export function printOnly(el: HTMLElement | null): void {
  if (!el) {
    window.print();
    return;
  }
  clearLeftovers();
  const hidden: Element[] = [];
  let node: HTMLElement | null = el;
  while (node && node !== document.body) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    for (const sibling of Array.from(parent.children)) {
      if (sibling !== node && !sibling.classList.contains(CLASS)) {
        sibling.classList.add(CLASS);
        hidden.push(sibling);
      }
    }
    node = parent;
  }
  let restored = false;
  const restore = () => {
    if (restored) return;
    restored = true;
    hidden.forEach((h) => h.classList.remove(CLASS));
    window.removeEventListener('afterprint', restore);
  };
  window.addEventListener('afterprint', restore);
  window.print();
  // No timer: some browsers return from print() before the dialog closes. .print-hide only
  // applies in print, so if afterprint never fires the screen is unaffected, and the next
  // printOnly() starts by clearing what is left over.
}

/** Remove marks left by a print whose afterprint never fired. */
function clearLeftovers(): void {
  document.querySelectorAll(`.${CLASS}`).forEach((h) => h.classList.remove(CLASS));
}
