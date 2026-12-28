/* Mail bodies as plain text. */
import { convert } from 'html-to-text';

export const htmlToText = (html) => convert(String(html || ''), { wordwrap: false, selectors: [{ selector: 'img', format: 'skip' }, { selector: 'a', options: { hideLinkHrefIfSameAsText: true, noAnchorUrl: true } }, { selector: 'table', format: 'dataTable', options: { uppercaseHeaderCells: false, maxColumnWidth: 200 } }, ...['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].map((s) => ({ selector: s, options: { uppercase: false } }))] })
  .replace(/[ \t]{3,}/g, '  ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

export const tidy = (t) => String(t || '').replace(/\r\n?/g, '\n').replace(/\u0000/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
/* a long text in pieces, cut at a line where one is near */
export function piece(text, from, size) {
  const a = Math.max(0, Math.min(Number(from) || 0, text.length)); let b = Math.min(text.length, a + size); if (b < text.length) { const nl = text.lastIndexOf('\n', b); if (nl > a + size * 0.7) b = nl; }
  return { text: text.slice(a, b), next: b < text.length ? b : null, total: text.length };
}
