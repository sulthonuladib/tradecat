/**
 * bitget.com orderbook locator.
 *
 * Bitget renders each book level as a `<ul>` with exactly three `<li>` cells:
 *
 *   price · amount · total
 *
 * The surrounding class names are Tailwind utilities / CSS-module hashes that
 * change between deploys, so the row is found structurally. The header row is
 * another `<ul>` (labels instead of numbers) and is skipped by the numeric
 * triple check. Keeping a few scoped hints first makes the common case cheap;
 * the full-page scan keeps working if Bitget renames the wrapper.
 */
import { detectRows } from '../detect';
import { locateRows } from './scan';
import type { ExchangeAdapter } from './types';

const ROW_SELECTORS = [
  '[class*="orderbook" i] ul',
  '[class*="order-book" i] ul',
  '[class*="depth" i] ul',
  '[data-testid*="orderbook" i] ul',
  // Live Bitget uses utility classes only, so the row itself is the anchor.
  'ul',
];

const SCOPE_SELECTORS = [
  '[class*="orderbook" i]',
  '[class*="order-book" i]',
  '[class*="depth" i]',
];

export const bitgetAdapter: ExchangeAdapter = {
  id: 'bitget',
  cacheMs: 300,
  locate(doc) {
    const hinted = locateRows(doc, { rows: ROW_SELECTORS, scopes: SCOPE_SELECTORS });
    if (hinted && hinted.length > 0) return hinted;

    // Header text is the last stable anchor when every class name changed.
    const header = Array.from(doc.querySelectorAll<HTMLElement>('*')).find(
      (el) => el.children.length === 0 && /^order book$/i.test((el.textContent ?? '').trim()),
    );
    const scope = header?.closest<HTMLElement>('[class*="react-grid-item" i]') ?? header?.parentElement ?? null;
    if (scope) {
      const rows = detectRows(scope, 2);
      if (rows.length > 0) return rows;
    }

    const rows = detectRows(doc.body, 2);
    return rows.length > 0 ? rows : null;
  },
};
