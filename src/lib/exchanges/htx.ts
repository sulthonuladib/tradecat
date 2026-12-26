/**
 * htx.com (formerly Huobi) orderbook locator.
 *
 * Each level is a `<p class="single-orderbook">` with three `<span>` cells:
 *
 *   price · amount · sum
 *
 * The last column is the *cumulative base amount* ("Sum (BTC)"), so the
 * product check rejects every row, same as KuCoin. The cells are mapped by
 * position and the row value is derived from price × amount.
 *
 * The page keeps a second, hidden copy of the book for its other layout. Its
 * cells are not visible, so they never become rows.
 */
import type { ExchangeAdapter } from './types';
import { rowsByPosition } from './scan';

const ROW_SELECTORS = [
  'p.single-orderbook',
  '[class*="single-orderbook" i]',
  '[class*="order-books" i] .asks > p, [class*="order-books" i] .bids > p',
];

export const htxAdapter: ExchangeAdapter = {
  id: 'htx',
  cacheMs: 300,
  locate: (doc) => rowsByPosition(doc, ROW_SELECTORS),
};
