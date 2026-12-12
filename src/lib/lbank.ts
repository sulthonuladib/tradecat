/**
 * LBank converted orderbook.
 *
 * LBank draws its spot orderbook on two `<canvas>` elements (asks above, bids
 * below), so there are no DOM cells to overlay. The page's orderbook component
 * sends each side to a Worker as a `RENDER` message containing the exact rows
 * it is about to paint (price, amount, cumulative sum, per-level ratio). This
 * module wraps `Worker.prototype.postMessage` - the same idea as the Bybit
 * depth hook - and keeps the last rows for each side, so the converted panel
 * shows the same levels, in the same order, at the same 20px row height.
 *
 * The converted panel is inserted into LBank's flex layout as a sibling of the
 * native order-book block: the native block keeps its width, the chart gets
 * narrower, and TradeCat's block takes the strip to the right of the native
 * book. That makes it part of the page layout instead of a floating overlay.
 *
 * If the Worker hook sees no data (or the page renders on the main thread),
 * the public `depth.do` endpoint is polled as a fallback. The hook has to be
 * installed at `document-start`, which is why `installLbankDepthHook()` is
 * called at the top of `main.ts` rather than from `boot()`.
 */
import { formatIdr, parseNumber, type IdrMode } from './format';
import { setHtml } from './dom';
import { currentRate, rateIsFallback } from './rate';
import { currentPair } from './site';
import { requestJson } from './store';

/** The subset of the shared orderbook config the converted panel uses. */
export interface LbankBookConfig {
  priceMode: IdrMode;
  volumeMode: IdrMode;
  prefix: string;
  priceColor: string;
  volumeColor: string;
  fit: boolean;
}

export interface LbankBookHandle {
  refresh(): void;
  destroy(): void;
  describe(): { adapter: string; rows: number; sample: string[] };
}

type Level = [price: string, qty: string, ratio?: number];

interface Depth {
  a: Level[];
  b: Level[];
  at: number;
  source: 'worker' | 'rest';
}

const NATIVE_ROW_H = 20;
const TAB_H = 44;
const OPS_H = 44;
const HEAD_H = 26;
const MID_H = 53;
const FOOTER_H = 30;
const BOTTOM_PAD = 8;
const MAX_ROWS = 24;
const MAX_REST_LEVELS = 50;
const MIN_PANEL_WIDTH = 240;
const MAX_PANEL_WIDTH = 320;
const MIN_CHART_WIDTH = 282;
const FALLBACK_DELAY_MS = 3000;
const POLL_INTERVAL_MS = 1500;
const REST_URL = 'https://api.lbkex.com/v2/depth.do';

const SELL_COLOR = '#db426b';
const BUY_COLOR = '#00ad7f';
const GOLD = '#ead05a';
const MUTED = '#767980';
const BORDER = '#18191b';
const PROC_BUY = 'rgba(0, 173, 127, 0.12)';
const PROC_SELL = 'rgba(246, 70, 93, 0.12)';
const TAG_BUY = '#0d241d';
const TAG_SELL = '#29151a';

// --- depth interception --------------------------------------------------

let installed = false;
let latest: Depth | null = null;
let restDepth: Depth | null = null;
const listeners = new Set<() => void>();

let workerAsks: Level[] = [];
let workerBids: Level[] = [];

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Worker rows are pre-formatted ("47,694.92"); parse them as exchange text. */
function textNum(value: unknown): number {
  return parseNumber(typeof value === 'string' || typeof value === 'number' ? value : null) ?? 0;
}

/** Side of a native RENDER payload: bids accumulate downward, asks upward. */
function detectSide(rows: any[]): 'ask' | 'bid' {
  const first = rows[0];
  const last = rows[rows.length - 1];
  const firstSum = textNum(first?.sum);
  const lastSum = textNum(last?.sum);
  if (firstSum > lastSum) return 'ask';
  if (lastSum > firstSum) return 'bid';

  // Same totals (or no `sum`): compare the prices with the native mid.
  const mid = nativeMidPrice();
  if (mid > 0) {
    const firstPrice = textNum(first?.price);
    const lastPrice = textNum(last?.price);
    if (Math.min(firstPrice, lastPrice) > mid) return 'ask';
    if (Math.max(firstPrice, lastPrice) < mid) return 'bid';
  }
  return 'ask';
}

function workerRowsToLevels(rows: unknown): Level[] {
  if (!Array.isArray(rows)) return [];
  const levels: Array<[string, string, number]> = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const price = textNum((row as any).price);
    const qty = textNum((row as any).amount);
    const ratio = num((row as any).ratio);
    if (!(price > 0) || !(qty > 0)) continue;
    levels.push([String(price), String(qty), ratio]);
  }
  return levels;
}

function publishWorker(): void {
  if (!workerAsks.length || !workerBids.length) return;
  latest = { a: workerAsks, b: workerBids, at: Date.now(), source: 'worker' };
  restDepth = null;
  for (const listener of listeners) listener();
}

function resetWorkerBook(): void {
  workerAsks = [];
  workerBids = [];
}

/** Wrap `Worker.prototype.postMessage` to see the rows LBank is painting. */
export function installLbankDepthHook(): void {
  if (installed) return;
  if (typeof Worker === 'undefined') return;
  installed = true;

  try {
    const proto = Worker.prototype as any;
    const original = proto.postMessage;
    if (typeof original !== 'function') return;

    proto.postMessage = function patched(this: Worker, message: unknown, ...rest: any[]): void {
      try {
        const payload = message as any;
        if (payload && payload.type === 'RENDER' && Array.isArray(payload.data?.rows)) {
          const rows = payload.data.rows;
          const levels = workerRowsToLevels(rows);
          if (levels.length) {
            const side = detectSide(rows);
            if (side === 'ask') {
              // The native ask canvas is painted worst -> best, top to bottom.
              workerAsks = levels.slice().reverse();
            } else {
              // Bids are painted best -> worst, the same order we store.
              workerBids = levels.slice();
            }
            publishWorker();
          }
        }
      } catch {
        /* never break the page's own renderer */
      }
      return original.apply(this, [message, ...rest]);
    };
  } catch {
    /* a page with a locked-down Worker still gets the REST fallback */
  }
}

// --- rendering -----------------------------------------------------------

const CSS = `
:host { all: initial; display: block; height: 100%; }
.panel {
  box-sizing: border-box;
  display: flex; flex-direction: column;
  width: 100%; height: 100%;
  background: #000000; color: #ffffff;
  font: 12px/1.2 "HarmonyOS Sans", Inter, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
  overflow: hidden; user-select: none;
}
.tabs {
  box-sizing: border-box; flex: none;
  display: flex; align-items: stretch; gap: 16px;
  height: ${TAB_H}px; padding: 0 16px;
  border-bottom: 1px solid ${BORDER};
}
.tab {
  position: relative;
  display: flex; align-items: center;
  font-size: 14px; font-weight: 500;
  color: ${MUTED};
}
.tab.active { color: #ffffff; }
.tab.active::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0;
  height: 2px; background: #ffffff;
}
.tab.muted { cursor: default; pointer-events: none; }
.ops {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center; gap: 8px;
  height: ${OPS_H}px; padding: 0 16px;
}
.ops .pair { color: #ffffff; font-size: 12px; }
.ops .status { color: ${MUTED}; font-size: 12px; }
.ops .spacer { flex: 1; }
.icon {
  all: unset; cursor: pointer; padding: 0 3px;
  color: ${MUTED}; font-size: 13px; line-height: 1;
}
.icon:hover { color: #ffffff; }
.head {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center;
  height: ${HEAD_H}px; padding: 6px 16px;
  color: ${MUTED}; font-size: 12px; line-height: 14px;
}
.head span:nth-child(1) { width: 69px; margin-right: 4px; }
.head span:nth-child(2) { flex: 1; }
.head span:nth-child(3) { width: 78px; margin-left: 6px; text-align: right; }
.rows {
  display: flex; flex-direction: column;
  flex: 1 1 auto; min-height: 0; overflow: hidden;
}
.sells, .buys { display: flex; flex-direction: column; flex: 0 0 auto; }
.row {
  position: relative; box-sizing: border-box;
  flex: 0 0 ${NATIVE_ROW_H}px; height: ${NATIVE_ROW_H}px;
  display: grid; grid-template-columns: 112px 78px 1fr;
  align-items: center; padding: 0 16px; overflow: hidden;
  font-size: 12px; line-height: ${NATIVE_ROW_H}px;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.row .depth {
  position: absolute; right: 0; top: 0; height: 100%;
  z-index: 0; transition: width 0.15s ease-out;
}
.row.sell .depth { background: ${PROC_SELL}; }
.row.buy .depth { background: ${PROC_BUY}; }
.row .v { position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; }
.row .v.price { color: var(--tc-price, ${GOLD}); }
.row .v.qty { color: #ffffff; text-align: right; }
.row .v.total { color: var(--tc-volume, ${GOLD}); text-align: right; }
.mid {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center; gap: 8px;
  height: ${MID_H}px; padding: 0 16px;
  font-variant-numeric: tabular-nums;
}
.mid .arrow {
  width: 0; height: 0; flex: none;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
}
.mid.down .arrow { border-top: 8px solid ${SELL_COLOR}; }
.mid.up .arrow { border-bottom: 8px solid ${BUY_COLOR}; }
.mid .cur { font-size: 20px; font-weight: 500; line-height: 23px; }
.mid.down .cur { color: ${SELL_COLOR}; }
.mid.up .cur { color: ${BUY_COLOR}; }
.mid .meta {
  margin-left: auto; flex: none;
  display: flex; flex-direction: column; align-items: flex-end; gap: 1px;
}
.mid .approx { color: ${MUTED}; font-size: 12px; line-height: 14px; }
.mid .rate { color: ${MUTED}; font-size: 11px; line-height: 13px; white-space: nowrap; }
.foot {
  box-sizing: border-box; flex: none;
  height: ${FOOTER_H}px; padding: 10px 16px 0;
}
.ratio { display: flex; align-items: center; height: 20px; }
.ratio .label {
  width: 20px; height: 20px; flex: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px;
}
.ratio .label.buy { background: ${TAG_BUY}; color: ${BUY_COLOR}; }
.ratio .label.sell { background: ${TAG_SELL}; color: ${SELL_COLOR}; }
.ratio .bars { flex: 1; display: flex; align-items: center; height: 20px; }
.ratio .bar {
  position: relative; height: 20px;
  display: flex; align-items: center; overflow: hidden;
  font-size: 12px; font-variant-numeric: tabular-nums;
}
.ratio .bar.buy { padding-left: 6px; background: rgba(0, 173, 127, 0.20); color: ${BUY_COLOR}; }
.ratio .bar.sell { padding: 0 6px; justify-content: flex-end; background: rgba(219, 66, 107, 0.20); color: ${SELL_COLOR}; }
`;

interface ConvertedRow {
  price: string;
  qty: string;
  total: string;
  pct: number;
}

interface RowParts {
  el: HTMLElement;
  depth: HTMLElement;
  price: HTMLElement;
  qty: HTMLElement;
  total: HTMLElement;
}

/**
 * Price/volume use the same user config as the DOM orderbooks:
 * `priceFormat` / `volumeFormat` of `full`, `compact` or `auto`, plus the
 * configured prefix. `fit` falls back to compact when the full number would
 * not fit in the converted columns.
 */
export function lbankPriceText(value: number, config: LbankBookConfig): string {
  const full = formatIdr(value, { mode: 'full', prefix: config.prefix, precision: 'price' });
  const compact = formatIdr(value, { mode: 'compact', prefix: config.prefix });
  if (config.priceMode === 'compact') return compact;
  if (config.priceMode === 'auto') return full.length <= 15 ? full : compact;
  return config.fit && full.length > 15 ? compact : full;
}

export function lbankVolumeText(value: number, config: LbankBookConfig): string {
  const full = formatIdr(value, { mode: 'full', prefix: config.prefix });
  const compact = formatIdr(value, { mode: 'compact', compactDecimals: 2, prefix: config.prefix });
  if (config.volumeMode === 'compact') return compact;
  if (config.volumeMode === 'auto') return full.length <= 11 ? full : compact;
  return config.fit && full.length > 11 ? compact : full;
}

const plainUsdt = (value: number): string => {
  const fixed = Math.abs(value) >= 1;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: fixed ? 2 : 0,
    maximumFractionDigits: fixed ? 2 : 8,
  });
};

function nativeMidPrice(): number {
  const el = document.querySelector<HTMLElement>('#orderbook_container .symbol-price .last-price');
  const value = parseNumber(el?.textContent ?? '');
  return value && value > 0 ? value : 0;
}

function nativeMidUp(): boolean | null {
  const el = document.querySelector<HTMLElement>('#orderbook_container .symbol-price .last-price');
  if (!el) return null;
  const cls = typeof el.className === 'string' ? el.className : '';
  // The wrapper also carries `lbk_up_down_tag`, so only a standalone token
  // (`... lbk_up_down_tag up ...`) describes the direction.
  const tokens = cls.split(/\s+/);
  if (tokens.includes('up')) return true;
  if (tokens.includes('down')) return false;
  return null;
}

/** B/S pressure from the same 20-level sum LBank uses for its bar. */
function ratioFromLevels(depth: Depth): number {
  const ask = depth.a.slice(0, 20).reduce((sum, [, qty]) => sum + num(qty), 0);
  const bid = depth.b.slice(0, 20).reduce((sum, [, qty]) => sum + num(qty), 0);
  if (ask === 0 && bid === 0) return 50;
  return Math.max(1, Math.min(99, Math.round((bid / (ask + bid)) * 100)));
}

/**
 * Convert one side to IDR rows.
 *
 * `levels` are best-first. The native ask canvas is painted worst -> best, so
 * asks are reversed. Each row carries the native per-level ratio when the
 * worker supplied one; the REST fallback derives it from the side total.
 */
function convertSide(
  levels: Level[],
  rate: number,
  side: 'sell' | 'buy',
  limit: number,
  config: LbankBookConfig,
): ConvertedRow[] {
  const top = levels.slice(0, Math.max(1, limit));
  const totalQty = top.reduce((sum, [, qty]) => sum + num(qty), 0);
  let cumulative = 0;
  const rows = top.map(([priceRaw, qtyRaw, ratio]) => {
    const price = num(priceRaw);
    const qty = num(qtyRaw);
    const priceIdr = price * rate;
    const levelIdr = qty * priceIdr;
    cumulative += levelIdr;
    return {
      price: lbankPriceText(priceIdr, config),
      qty: lbankVolumeText(levelIdr, config),
      total: lbankVolumeText(cumulative, config),
      pct: ratio !== undefined && Number.isFinite(ratio) && ratio > 0
        ? Math.min(100, ratio * 100)
        : totalQty > 0
          ? Math.min(100, (qty / totalQty) * 100)
          : 0,
    };
  });
  return side === 'sell' ? rows.reverse() : rows;
}

export function mountLbankBook(options: { getConfig: () => LbankBookConfig }): LbankBookHandle {
  // The host itself is the flex child LBank sees, so it must be a plain
  // `<section>` with their block classes; the panel lives in a shadow root.
  const host = document.createElement('section');
  host.id = 'tradecat-book-host';
  host.className = 'trading_block horizontal';
  host.setAttribute('data-tradecat-block', 'book');
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;

  const panel = document.createElement('div');
  panel.className = 'panel';
  setHtml(panel, `
    <div class="tabs">
      <span class="tab active">Converted IDR</span>
      <span class="tab muted" title="Use the native panel for recent trades">Trades</span>
    </div>
    <div class="ops">
      <span class="pair">—</span>
      <span class="status">waiting…</span>
      <span class="spacer"></span>
      <button class="icon" data-act="refresh" title="Refresh depth">↻</button>
    </div>
    <div class="head"><span>Price (IDR)</span><span>Qty (IDR)</span><span>Total (IDR)</span></div>
    <div class="rows">
      <div class="sells"></div>
      <div class="mid down">
        <span class="arrow"></span>
        <span class="cur">—</span>
        <span class="meta"><span class="approx"></span><span class="rate"></span></span>
      </div>
      <div class="buys"></div>
    </div>
    <div class="foot">
      <div class="ratio">
        <span class="label buy">B</span>
        <div class="bars"><div class="bar buy"><span class="buy-pct">50%</span></div><div class="bar sell"><span class="sell-pct">50%</span></div></div>
        <span class="label sell">S</span>
      </div>
    </div>`);

  shadow.append(style, panel);

  const $ = <T extends Element>(selector: string): T => panel.querySelector(selector) as T;
  const pairEl = $<HTMLElement>('.ops .pair');
  const statusEl = $<HTMLElement>('.ops .status');
  const rateEl = $<HTMLElement>('.mid .rate');
  const sellEl = $<HTMLElement>('.sells');
  const buyEl = $<HTMLElement>('.buys');
  const midEl = $<HTMLElement>('.mid');
  const footEl = $<HTMLElement>('.foot');
  const curEl = $<HTMLElement>('.mid .cur');
  const approxEl = $<HTMLElement>('.mid .approx');
  const buyBarEl = $<HTMLElement>('.ratio .bar.buy');
  const sellBarEl = $<HTMLElement>('.ratio .bar.sell');
  const buyPctEl = $<HTMLElement>('.ratio .buy-pct');
  const sellPctEl = $<HTMLElement>('.ratio .sell-pct');

  const sellRows = Array.from({ length: MAX_ROWS }, () => makeRow('sell'));
  const buyRows = Array.from({ length: MAX_ROWS }, () => makeRow('buy'));
  sellEl.append(...sellRows.map((row) => row.el));
  buyEl.append(...buyRows.map((row) => row.el));

  let stopped = false;
  let scheduled = false;
  let pollTimer: ReturnType<typeof setInterval> | null = null;
  let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  let layoutTimer: ReturnType<typeof setInterval> | null = null;
  let base = '';
  let quote = '';
  let perSide = 10;
  let lastMid = 0;

  let layoutBook: HTMLElement | null = null;
  let bookNaturalWidth = 0;
  let bookOriginalFlex = '';
  let panelWidth = 0;

  function makeRow(kind: 'sell' | 'buy'): RowParts {
    const el = document.createElement('div');
    el.className = `row ${kind}`;
    const depth = document.createElement('div');
    depth.className = 'depth';
    const price = document.createElement('span');
    price.className = 'v price';
    const qty = document.createElement('span');
    qty.className = 'v qty';
    const total = document.createElement('span');
    total.className = 'v total';
    el.append(depth, price, qty, total);
    return { el, depth, price, qty, total };
  }

  const setRatio = (buyPct: number): void => {
    const sellPct = 100 - buyPct;
    buyBarEl.style.flex = `${buyPct} 1 0%`;
    sellBarEl.style.flex = `${sellPct} 1 0%`;
    buyPctEl.textContent = `${buyPct}%`;
    sellPctEl.textContent = `${sellPct}%`;
  };

  const writeSide = (rows: RowParts[], converted: ConvertedRow[]): void => {
    rows.forEach((row, index) => {
      const data = index < perSide ? converted[index] : undefined;
      if (!data) {
        row.el.style.display = 'none';
        return;
      }
      row.el.style.display = 'grid';
      row.price.textContent = data.price;
      row.qty.textContent = data.qty;
      row.total.textContent = data.total;
      row.depth.style.width = `${data.pct}%`;
      row.el.title = `${data.price} · ${data.qty} · ${data.total}`;
    });
  };

  const render = (): void => {
    if (stopped) return;
    const depth = latest ?? restDepth;
    const rate = currentRate().rate;
    const config = options.getConfig();
    panel.style.setProperty('--tc-price', config.priceColor || GOLD);
    panel.style.setProperty('--tc-volume', config.volumeColor || GOLD);
    pairEl.textContent = base && quote ? `${base}/${quote}` : '—';
    rateEl.textContent = rateIsFallback()
      ? 'install rate updater'
      : rate > 0
        ? `1 USDT = ${formatIdr(rate, { mode: 'full', prefix: 'Rp. ' })}`
        : 'rate not set';
    statusEl.textContent = latest ? 'live worker' : restDepth ? 'rest poll' : 'waiting…';

    if (!depth || rate <= 0) {
      for (const row of [...sellRows, ...buyRows]) row.el.style.display = 'none';
      curEl.textContent = '—';
      approxEl.textContent = '';
      setRatio(50);
      return;
    }

    writeSide(sellRows, convertSide(depth.a, rate, 'sell', perSide, config));
    writeSide(buyRows, convertSide(depth.b, rate, 'buy', perSide, config));
    setRatio(ratioFromLevels(depth));

    const nativeMid = nativeMidPrice();
    const bestAsk = num(depth.a[0]?.[0]);
    const bestBid = num(depth.b[0]?.[0]);
    const midUsdt = nativeMid || (bestAsk && bestBid ? (bestAsk + bestBid) / 2 : bestAsk || bestBid);
    const nativeUp = nativeMidUp();
    const up = nativeUp === null ? midUsdt >= lastMid : nativeUp;
    if (midUsdt > 0) lastMid = midUsdt;

    midEl.classList.toggle('up', up);
    midEl.classList.toggle('down', !up);
    curEl.textContent = midUsdt > 0 ? lbankPriceText(midUsdt * rate, config) : '—';
    approxEl.textContent = midUsdt > 0 ? `≈ ${plainUsdt(midUsdt)} USDT` : '';
  };

  const schedule = (): void => {
    if (scheduled || stopped) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      render();
    });
  };

  const stopPolling = (): void => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
  };

  const onDepth = (): void => {
    if (latest) stopPolling();
    schedule();
  };

  const loadRest = async (): Promise<void> => {
    if (stopped || !base || !quote || latest) return;
    try {
      const symbol = `${base}_${quote}`.toLowerCase();
      const body = await requestJson<any>(
        `${REST_URL}?symbol=${encodeURIComponent(symbol)}&size=${MAX_REST_LEVELS}`,
        10000,
      );
      if (String(body?.result) !== 'true' || latest) return;
      const asks = Array.isArray(body?.data?.asks) ? body.data.asks : [];
      const bids = Array.isArray(body?.data?.bids) ? body.data.bids : [];
      const a: Level[] = asks
        .map((row: unknown) => (Array.isArray(row) ? ([String(row[0]), String(row[1])] as Level) : null))
        .filter((row: Level | null): row is Level => row !== null && num(row[0]) > 0 && num(row[1]) > 0);
      const b: Level[] = bids
        .map((row: unknown) => (Array.isArray(row) ? ([String(row[0]), String(row[1])] as Level) : null))
        .filter((row: Level | null): row is Level => row !== null && num(row[0]) > 0 && num(row[1]) > 0);
      if (!a.length && !b.length) return;
      restDepth = { a, b, at: Date.now(), source: 'rest' };
      schedule();
    } catch {
      /* leave the panel on "waiting" */
    }
  };

  const startFallback = (): void => {
    if (pollTimer || latest || stopped) return;
    void loadRest();
    pollTimer = setInterval(() => {
      if (!latest) void loadRest();
    }, POLL_INTERVAL_MS);
  };

  // --- layout: chart | native orderbook | converted book -----------------
  //
  // LBank lays the trading screen out with flexbox blocks identified by
  // `data-block-id`. The converted panel is inserted directly after the
  // `order-book` block, so it is a real sibling in that row. The native block
  // is pinned to its current width so the panel does not steal its space; the
  // chart gives up the room instead. Everything is restored when the panel is
  // hidden or the page changes.

  const restoreBook = (): void => {
    if (!layoutBook) return;
    if (layoutBook.isConnected) layoutBook.style.flex = bookOriginalFlex;
    layoutBook = null;
    bookNaturalWidth = 0;
    bookOriginalFlex = '';
  };

  const hidePanel = (): void => {
    host.style.display = 'none';
    restoreBook();
  };

  /** Minimum width of the other blocks in the order-book row. */
  const otherBlocksMinWidth = (row: HTMLElement, book: HTMLElement): number => {
    let total = 0;
    for (const child of Array.from(row.children)) {
      if (!(child instanceof HTMLElement) || child === book || child === host) continue;
      if (getComputedStyle(child).display === 'none') continue;
      const min = parseFloat(getComputedStyle(child).minWidth);
      total += Number.isFinite(min) ? min : 0;
    }
    return total;
  };

  const applyLayout = (): boolean => {
    const book = document.querySelector<HTMLElement>('[data-block-id="order-book"]');
    // The panel belongs in the same flex row as the native order-book block.
    // With the default workspace that row is `content`; a saved professional
    // layout puts `order-book` directly in the inner `main` row instead, so
    // never assume a particular container id.
    const row = book?.parentElement ?? null;
    if (!book || !row) {
      hidePanel();
      return false;
    }

    if (book !== layoutBook) {
      restoreBook();
      layoutBook = book;
      bookOriginalFlex = book.style.flex;
      // If the panel is still in the page, take it out of the flex row for one
      // measurement so the native book reports its own width rather than the
      // squeezed width.
      const attached = host.isConnected;
      const previousDisplay = host.style.display;
      if (attached) host.style.display = 'none';
      bookNaturalWidth = book.getBoundingClientRect().width;
      if (attached) host.style.display = previousDisplay;
    }
    if (!(bookNaturalWidth > 0)) bookNaturalWidth = book.getBoundingClientRect().width;
    if (!(bookNaturalWidth > 0)) {
      hidePanel();
      return false;
    }

    const rowWidth = row.clientWidth;
    const chart = document.querySelector<HTMLElement>('[data-block-id="chart"]');
    const nestedChart = chart && chart.parentElement !== row ? MIN_CHART_WIDTH : 0;
    const othersMin = Math.max(MIN_CHART_WIDTH, otherBlocksMinWidth(row, book) + nestedChart);
    const panelWant = Math.max(MIN_PANEL_WIDTH, Math.min(MAX_PANEL_WIDTH, bookNaturalWidth));
    const needed = othersMin + panelWant + bookNaturalWidth + 8;
    if (rowWidth < needed) {
      hidePanel();
      return false;
    }

    panelWidth = Math.min(panelWant, rowWidth - othersMin - bookNaturalWidth - 8);
    if (panelWidth < MIN_PANEL_WIDTH) {
      hidePanel();
      return false;
    }

    // Pin the native book to the width it would have had without the panel.
    const bookFlex = `0 0 ${Math.round(bookNaturalWidth)}px`;
    if (book.style.flex !== bookFlex) book.style.flex = bookFlex;
    host.style.flex = `0 0 ${Math.round(panelWidth)}px`;
    host.style.minWidth = `${MIN_PANEL_WIDTH}px`;
    host.style.minHeight = '0';
    host.style.display = '';

    if (host.parentElement !== row || host.previousElementSibling !== book) {
      book.after(host);
    }
    return true;
  };

  const updateRowCount = (): void => {
    const ask = document.querySelector<HTMLCanvasElement>('#orderbook_container .orderlist.asks canvas');
    const bid = document.querySelector<HTMLCanvasElement>('#orderbook_container .orderlist.bids canvas');
    const askRect = ask?.getBoundingClientRect() ?? null;
    const bidRect = bid?.getBoundingClientRect() ?? null;
    const nativeRows = askRect ? Math.max(1, Math.round(askRect.height / NATIVE_ROW_H)) : 10;

    // Match the native mid gap and the 8px strip under the ratio bar, so the
    // converted rows line up with LBank's two canvases row for row.
    let midHeight = MID_H;
    let bottomPad = BOTTOM_PAD;
    if (askRect && bidRect) {
      const gap = bidRect.top - askRect.bottom;
      if (gap > 20 && gap < 80) midHeight = gap;
    }
    const ratioBar = document.querySelector<HTMLElement>('.orderbook_buy_sell_ratio');
    const book = document.querySelector<HTMLElement>('[data-block-id="order-book"]');
    const ratioRect = ratioBar?.getBoundingClientRect() ?? null;
    const bookRect = book?.getBoundingClientRect() ?? null;
    if (ratioRect && bookRect) bottomPad = Math.max(0, bookRect.bottom - ratioRect.bottom);
    midEl.style.height = `${midHeight}px`;
    footEl.style.marginBottom = `${bottomPad}px`;

    const available = host.getBoundingClientRect().height;
    const fit = Math.max(
      1,
      Math.round(
        (available - TAB_H - OPS_H - HEAD_H - FOOTER_H - midHeight - bottomPad) / (NATIVE_ROW_H * 2),
      ),
    );
    perSide = Math.max(1, Math.min(MAX_ROWS, nativeRows, fit));
  };

  const layout = (): void => {
    if (stopped) return;
    if (!applyLayout()) return;
    updateRowCount();
    render();
  };

  const syncPair = (): void => {
    const pair = currentPair();
    if (!pair) {
      host.style.display = 'none';
      base = '';
      quote = '';
      latest = null;
      restDepth = null;
      resetWorkerBook();
      stopPolling();
      return;
    }
    if (pair.base === base && pair.quote === quote) return;
    base = pair.base;
    quote = pair.quote;
    latest = null;
    restDepth = null;
    lastMid = 0;
    resetWorkerBook();
    stopPolling();
    fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
    schedule();
  };

  // --- interactions -------------------------------------------------------

  panel.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!target) return;
    const action = target.dataset['act'];
    if (action === 'refresh') {
      latest = null;
      restDepth = null;
      resetWorkerBook();
      stopPolling();
      void loadRest();
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
      schedule();
    }
  });

  const mount = (): void => {
    if (!document.body) {
      requestAnimationFrame(mount);
      return;
    }
    document.body.appendChild(host);
    syncPair();
    layout();
    listeners.add(onDepth);
    window.addEventListener('resize', layout, { passive: true });
    window.addEventListener('scroll', layout, { passive: true, capture: true });
    layoutTimer = setInterval(layout, 600);
    fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
    schedule();
  };

  mount();

  return {
    refresh: () => {
      syncPair();
      layout();
      schedule();
    },
    destroy: () => {
      stopped = true;
      listeners.delete(onDepth);
      window.removeEventListener('resize', layout);
      window.removeEventListener('scroll', layout, { capture: true });
      stopPolling();
      if (layoutTimer) clearInterval(layoutTimer);
      restoreBook();
      host.remove();
    },
    describe: () => {
      const depth = latest ?? restDepth;
      const rows = depth ? Math.min(depth.a.length, perSide) + Math.min(depth.b.length, perSide) : 0;
      const sample = sellRows[Math.max(0, perSide - 1)]?.el.textContent?.trim().replace(/\s+/g, ' ') ?? '';
      return { adapter: 'lbank:converted-book', rows, sample: sample ? [sample] : [] };
    },
  };
}
