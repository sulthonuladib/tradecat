/**
 * OKX converted orderbook.
 *
 * OKX draws its spot orderbook on a stack of `<canvas>` elements (price bars,
 * text and hit-testing layers), so there are no DOM cells to overlay. The page
 * itself consumes a `books-grouped` WebSocket feed, but that stream starts with
 * deltas and does not give us an easy snapshot. Instead this module subscribes
 * to OKX's public `books` channel (snapshot + incremental updates), maintains
 * the book in memory and renders a converted IDR twin of the native panel. The
 * panel is inserted into OKX's FlexLayout on the right of the native order
 * book: the whole left column (chart and any Buy/Sell pane stacked below it) is
 * narrowed, the native book slides left, and TradeCat's pane takes the freed
 * strip between the native book and the trade form. Rows use the same 23px
 * height as OKX's canvas so both books line up row for row.
 * If the socket is unavailable, the public `/api/v5/market/books` endpoint is
 * polled as a fallback.
 */
import { formatIdr, parseNumber } from './format';
import { setHtml } from './dom';
import { currentRate, rateIsFallback } from './rate';
import { currentPair } from './site';
import { requestJson } from './store';

export interface OkxBookHandle {
  refresh(): void;
  destroy(): void;
  describe(): { adapter: string; rows: number; sample: string[] };
}

type Level = [string, string];

interface Depth {
  a: Level[];
  b: Level[];
  at: number;
  source: 'ws' | 'rest';
}

const PANEL_WIDTH = 300;
const MIN_PANEL_WIDTH = 240;
const MIN_CHART_WIDTH = 280;
const GAP = 4;
const HEADER_H = 40;
const SUB_H = 30;
const COLS_H = 32;
const MID_H = 35;
const FOOTER_H = 41;
const ROW_H = 23;
const MAX_ROWS = 24;
const MAX_LEVELS = 100;
const WS_URL = 'wss://ws.okx.com/ws/v5/public';
const REST_URL = 'https://www.okx.com/api/v5/market/books';
const FALLBACK_DELAY_MS = 4000;
const POLL_INTERVAL_MS = 3000;
const RECONNECT_MS = 3000;

const SELL_COLOR = '#f6465d';
const BUY_COLOR = '#0ecb81';
const GOLD = '#ead05a';
const MUTED = '#909090';
const BAR_BUY = '#25a750';
const BAR_SELL = '#ca3f64';

// --- live feed -----------------------------------------------------------

let latest: Depth | null = null;
let restDepth: Depth | null = null;
let socket: WebSocket | null = null;
let socketKey = '';
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let stoppedFeed = false;
const listeners = new Set<() => void>();

let asks = new Map<string, number>();
let bids = new Map<string, number>();
let activeInst = '';

function num(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function applySide(map: Map<string, number>, rows: unknown): void {
  if (!Array.isArray(rows)) return;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const price = String(row[0]);
    const size = num(row[1]);
    if (!(num(price) > 0)) continue;
    if (size > 0) map.set(price, size);
    else map.delete(price);
  }
}

function sortLevels(map: Map<string, number>, side: 'ask' | 'bid'): Level[] {
  const rows = [...map.entries()].filter(([, size]) => size > 0);
  rows.sort((a, b) => (side === 'ask' ? num(a[0]) - num(b[0]) : num(b[0]) - num(a[0])));
  return rows.slice(0, MAX_LEVELS).map(([price, size]) => [price, String(size)]);
}

function publish(): void {
  if (stoppedFeed) return;
  const a = sortLevels(asks, 'ask');
  const b = sortLevels(bids, 'bid');
  if (!a.length && !b.length) return;
  latest = { a, b, at: Date.now(), source: 'ws' };
  restDepth = null;
  for (const listener of listeners) listener();
}

function ingest(message: any): void {
  if (!message || typeof message !== 'object') return;
  const arg = message.arg;
  if (!arg || arg.channel !== 'books' || String(arg.instId).toUpperCase() !== activeInst) return;
  const data = Array.isArray(message.data) ? message.data[0] : null;
  if (!data) return;

  if (message.action === 'snapshot') {
    asks = new Map();
    bids = new Map();
  }
  applySide(asks, data.asks);
  applySide(bids, data.bids);
  publish();
}

function closeSocket(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (socket) {
    try {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onerror = null;
      socket.onclose = null;
      socket.close();
    } catch {
      /* ignore */
    }
    socket = null;
  }
}

function connect(pair: { base: string; quote: string }): void {
  const instId = `${pair.base}-${pair.quote}`.toUpperCase();
  activeInst = instId;
  if (socketKey === instId && socket) return;
  socketKey = instId;
  closeSocket();
  if (stoppedFeed || typeof WebSocket === 'undefined') return;

  try {
    const ws = new WebSocket(WS_URL);
    socket = ws;
    ws.onopen = () => {
      try {
        ws.send(JSON.stringify({ op: 'subscribe', args: [{ channel: 'books', instId }] }));
      } catch {
        /* fallback polling takes over */
      }
    };
    ws.onmessage = (event) => {
      try {
        ingest(typeof event.data === 'string' ? JSON.parse(event.data) : null);
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onerror = () => {
      /* onclose schedules the reconnect / fallback */
    };
    ws.onclose = () => {
      if (stoppedFeed) return;
      socket = null;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        if (activeInst === instId) connect(pair);
      }, RECONNECT_MS);
    };
  } catch {
    socket = null;
  }
}

function resetFeed(): void {
  latest = null;
  restDepth = null;
  asks = new Map();
  bids = new Map();
  activeInst = '';
  socketKey = '';
  closeSocket();
}

// --- rendering -----------------------------------------------------------

const CSS = `
:host { all: initial; }
.panel {
  position: absolute; inset: 0;
  display: flex; flex-direction: column;
  font: 12px/1.2 Inter, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
  color: #ffffff; background: #000000;
  border-radius: 0; overflow: hidden; user-select: none;
}
.head {
  display: flex; align-items: stretch; flex: none;
  height: ${HEADER_H}px; padding-left: 8px;
  background: #000000;
}
.tabs { display: flex; align-items: stretch; gap: 16px; flex: 1; }
.tab {
  display: flex; align-items: flex-start; padding-top: 13px;
  font-size: 14px; font-weight: 400; line-height: 14px;
  color: #fafafa;
}
.tab.active { color: #fafafa; }
.tab.muted { color: ${MUTED}; cursor: default; pointer-events: none; }
.head .icons { display: flex; align-items: center; gap: 2px; padding-right: 4px; }
.icon {
  all: unset; cursor: pointer; padding: 4px 5px; border-radius: 4px;
  color: ${MUTED}; font-size: 13px; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
}
.icon:hover { color: #ffffff; background: rgba(255,255,255,0.06); }
.sub {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 6px; flex: none;
  height: ${SUB_H}px; padding: 6px 12px 0;
  color: ${MUTED}; font-size: 12px; font-weight: 400;
}
.sub .pair { color: #fafafa; }
.sub .status { color: ${MUTED}; }
.sub .spacer { flex: 1; }
.sub .rate { color: ${MUTED}; font-size: 11px; }
.cols {
  box-sizing: border-box;
  display: grid; grid-template-columns: 118px 82px 76px; gap: 0;
  align-items: center; flex: none;
  height: 16px; margin: 10px 0 6px; padding: 0 12px;
  color: ${MUTED}; font-size: 12px; font-weight: 400; line-height: 16px;
}
.cols span:nth-child(2), .cols span:nth-child(3) { text-align: right; }
.rows { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
.sell, .buy { display: flex; flex-direction: column; flex: 0 0 auto; }
.row {
  position: relative; flex: 0 0 ${ROW_H}px; min-height: ${ROW_H}px;
  display: grid; grid-template-columns: 118px 82px 76px; gap: 0;
  align-items: center; padding: 0 12px; overflow: hidden;
  font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.row .depth {
  position: absolute; right: 0; top: 0; height: 100%;
  z-index: 0; transition: width 0.15s ease-out;
}
.row.sell .depth { background: rgba(246, 70, 93, 0.28); }
.row.buy .depth { background: rgba(14, 203, 129, 0.28); }
.row .v { position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; }
.row .v.price { color: ${GOLD}; }
.row .v.qty { color: #ffffff; text-align: right; }
.row .v.total { color: ${GOLD}; text-align: right; }
.mid {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 8px; flex: none;
  height: ${MID_H}px; padding: 0 12px;
  background: #000000;
  border-top: 1px solid #1c1e24; border-bottom: 1px solid #1c1e24;
  font-variant-numeric: tabular-nums;
}
.mid .arrow {
  width: 0; height: 0; flex: none;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
}
.mid.down .arrow { border-top: 8px solid ${SELL_COLOR}; }
.mid.up .arrow { border-bottom: 8px solid ${BUY_COLOR}; }
.mid .cur { font-size: 16px; font-weight: 600; line-height: 18px; }
.mid.down .cur { color: ${SELL_COLOR}; }
.mid.up .cur { color: ${BUY_COLOR}; }
.mid .approx { color: #6a6e73; font-size: 12px; }
.mid .spacer { flex: 1; }
.foot {
  box-sizing: border-box; flex: none;
  height: ${FOOTER_H}px; padding: 13px 12px 8px;
  background: #000000;
}
.ratio {
  position: relative; height: 20px;
  display: flex; align-items: center;
  overflow: hidden; background: #0b0b0d;
}
.ratio .buy-bg, .ratio .sell-bg { position: absolute; top: 0; height: 100%; }
.ratio .buy-bg { left: 0; background: rgba(37, 167, 80, 0.20); }
.ratio .sell-bg { right: 0; background: rgba(202, 63, 100, 0.20); }
.ratio .side {
  position: relative; z-index: 1;
  display: flex; align-items: center; gap: 5px;
  font-size: 12px; font-variant-numeric: tabular-nums;
}
.ratio .buy-side { padding-left: 0; color: ${BAR_BUY}; }
.ratio .sell-side { margin-left: auto; padding-right: 0; color: ${BAR_SELL}; }
.ratio .tag {
  width: 18px; height: 18px; border: 1px solid currentColor; border-radius: 2px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 12px; line-height: 1;
}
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

const currency = (value: number): string => formatIdr(value, { decimals: 2 });
const compact = (value: number): string => formatIdr(value, { mode: 'compact', compactDecimals: 6 });
const plainUsdt = (value: number): string => {
  const fixed = Math.abs(value) >= 1;
  return value.toLocaleString('en-US', {
    minimumFractionDigits: fixed ? 2 : 0,
    maximumFractionDigits: fixed ? 2 : 8,
  });
};

/** Native-style B/S pressure bar at the bottom of the OKX book. */
function ratioFromDepth(depth: Depth, perSide: number): number {
  const bid = depth.b.slice(0, perSide).reduce((sum, [, qty]) => sum + num(qty), 0);
  const ask = depth.a.slice(0, perSide).reduce((sum, [, qty]) => sum + num(qty), 0);
  const total = bid + ask;
  if (!(total > 0)) return 50;
  return Math.max(1, Math.min(99, Math.round((bid / total) * 100)));
}

/** asks are reversed (best ask sits at the bottom, next to the mid price). */
function convertSide(levels: Level[], rate: number, side: 'sell' | 'buy', limit: number): ConvertedRow[] {
  const top = levels.slice(0, Math.max(1, limit));
  let cumulative = 0;
  const rows = top.map(([priceRaw, qtyRaw]) => {
    const price = num(priceRaw);
    const qty = num(qtyRaw);
    const priceIdr = price * rate;
    const levelIdr = qty * priceIdr;
    cumulative += levelIdr;
    return {
      price: currency(priceIdr),
      qty: compact(levelIdr),
      total: compact(cumulative),
      raw: cumulative,
    };
  });
  let max = 0;
  for (const row of rows) max = Math.max(max, row.raw);
  const converted = rows.map(({ raw, ...row }) => ({ ...row, pct: max > 0 ? (raw / max) * 100 : 0 }));
  return side === 'sell' ? converted.reverse() : converted;
}

export function mountOkxBook(): OkxBookHandle {
  stoppedFeed = false;
  const host = document.createElement('div');
  host.id = 'tradecat-book-host';
  host.style.cssText = `position:absolute;z-index:20;left:0;top:0;width:${PANEL_WIDTH}px;height:400px;display:none;`;
  const shadow = host.attachShadow({ mode: 'open' });

  // OKX's FlexLayout splitters are solid 3px lines. Once the chart/book panes
  // are narrowed and the order book slides left, the stale splitters cut
  // through the converted panel. Keep the resize hit areas but only show the
  // line while the user hovers/drags one.
  const splitterStyle = document.createElement('style');
  splitterStyle.textContent = `.flexlayout__splitter { background: transparent !important; }
.flexlayout__splitter:hover, .flexlayout__splitter:active { background: #2e2e2e !important; }`;
  (document.head ?? document.documentElement).appendChild(splitterStyle);

  const style = document.createElement('style');
  style.textContent = CSS;

  const panel = document.createElement('div');
  panel.className = 'panel';
  setHtml(panel, `
    <div class="head">
      <div class="tabs">
        <span class="tab active">Converted IDR</span>
        <span class="tab muted" title="Use the native panel for last trades">Last trades</span>
      </div>
      <div class="icons">
        <button class="icon" data-act="refresh" title="Refresh depth">↻</button>
      </div>
    </div>
    <div class="sub">
      <span class="pair">—</span>
      <span class="status">waiting…</span>
      <span class="spacer"></span>
      <span class="rate"></span>
    </div>
    <div class="cols"><span>Price (IDR)</span><span>Qty (IDR)</span><span>Total (IDR)</span></div>
    <div class="rows">
      <div class="sell"></div>
      <div class="mid down"><span class="arrow"></span><span class="cur">—</span><span class="approx"></span><span class="spacer"></span></div>
      <div class="buy"></div>
    </div>
    <div class="foot">
      <div class="ratio">
        <div class="buy-bg"></div><div class="sell-bg"></div>
        <div class="side buy-side"><span class="tag">B</span><span class="buy-pct">50%</span></div>
        <div class="side sell-side"><span class="sell-pct">50%</span><span class="tag">S</span></div>
      </div>
    </div>`);

  shadow.append(style, panel);

  const $ = <T extends Element>(selector: string): T => panel.querySelector(selector) as T;
  const pairEl = $<HTMLElement>('.sub .pair');
  const statusEl = $<HTMLElement>('.sub .status');
  const rateEl = $<HTMLElement>('.sub .rate');
  const colsEl = $<HTMLElement>('.cols');
  const footEl = $<HTMLElement>('.foot');
  const sellEl = $<HTMLElement>('.sell');
  const buyEl = $<HTMLElement>('.buy');
  const midEl = $<HTMLElement>('.mid');
  const curEl = $<HTMLElement>('.mid .cur');
  const approxEl = $<HTMLElement>('.mid .approx');
  const buyBgEl = $<HTMLElement>('.ratio .buy-bg');
  const sellBgEl = $<HTMLElement>('.ratio .sell-bg');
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
  let layoutRoot: HTMLElement | null = null;
  const originalWidths = new Map<HTMLElement, string>();
  const originalLefts = new Map<HTMLElement, string>();
  let paneApplied = false;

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
    buyBgEl.style.width = `${buyPct}%`;
    sellBgEl.style.width = `${sellPct}%`;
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

  /** OKX's native mid-price ticker, so the arrow matches the page. */
  const nativePrice = (): { value: number; up: boolean } | null => {
    const wrap = document.querySelector<HTMLElement>('[class*="index_priceWrap" i]');
    const el = wrap?.querySelector<HTMLElement>('[class*="index_tickerPrice" i], button') ?? null;
    if (!el) return null;
    const value = parseNumber(el.textContent ?? '');
    if (!value || value <= 0) return null;
    const cls = typeof wrap?.className === 'string' ? wrap.className : '';
    const up = /(?:^|[_-])up(?:[_-]|$)/i.test(cls) || (!/(?:^|[_-])down(?:[_-]|$)/i.test(cls) && value >= lastMid);
    return { value, up };
  };

  const render = (): void => {
    if (stopped) return;
    const depth = latest ?? restDepth;
    const rate = currentRate().rate;
    pairEl.textContent = base && quote ? `${base}/${quote}` : '—';
    rateEl.textContent = rateIsFallback()
      ? 'install rate updater'
      : rate > 0
        ? `1 USDT = ${formatIdr(rate, { mode: 'full', prefix: 'Rp. ' })}`
        : 'rate not set';
    statusEl.textContent = latest ? 'live ws' : restDepth ? 'rest fallback' : 'waiting…';

    if (!depth || rate <= 0) {
      for (const row of [...sellRows, ...buyRows]) row.el.style.display = 'none';
      curEl.textContent = '—';
      approxEl.textContent = '';
      setRatio(50);
      return;
    }

    writeSide(sellRows, convertSide(depth.a, rate, 'sell', perSide));
    writeSide(buyRows, convertSide(depth.b, rate, 'buy', perSide));
    setRatio(ratioFromDepth(depth, perSide));

    const native = nativePrice();
    const bestAsk = num(depth.a[0]?.[0]);
    const bestBid = num(depth.b[0]?.[0]);
    const midUsdt = native?.value ?? (bestAsk && bestBid ? (bestAsk + bestBid) / 2 : bestAsk || bestBid);
    const up = native ? native.up : midUsdt >= lastMid;
    if (midUsdt > 0) lastMid = midUsdt;

    midEl.classList.toggle('up', up);
    midEl.classList.toggle('down', !up);
    curEl.textContent = midUsdt > 0 ? currency(midUsdt * rate) : '—';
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

  const onDepth = (): void => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (fallbackTimer) {
      clearTimeout(fallbackTimer);
      fallbackTimer = null;
    }
    schedule();
  };

  const loadRest = async (): Promise<void> => {
    if (stopped || !base || !quote || latest) return;
    try {
      const body = await requestJson<any>(
        `${REST_URL}?instId=${encodeURIComponent(`${base}-${quote}`)}&sz=50`,
        10000,
      );
      const row = body?.data?.[0];
      if (!row || latest) return;
      restDepth = { a: row.asks ?? [], b: row.bids ?? [], at: Date.now(), source: 'rest' };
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

  // --- layout -------------------------------------------------------------
  //
  // OKX lays the trading screen out with FlexLayout: each widget is an
  // absolutely positioned `.flexlayout__tabset` plus a sibling
  // `.flexlayout__tab` for its content. We keep the native order book where it
  // is and make room for the converted book on its right: narrow every pane in
  // the left column, slide the order-book panes left, then insert TradeCat's
  // pane between the native book and the trade form. Everything stays inside
  // `.flexlayout__layout`, so resizing and OKX's own drag/drop keep working.

  const tabsetFor = (label: RegExp): HTMLElement | null => {
    const buttons = Array.from(document.querySelectorAll<HTMLElement>('.flexlayout__tab_button'));
    const button = buttons.find((item) => label.test((item.textContent ?? '').replace(/\s+/g, ' ').trim()));
    return button?.closest<HTMLElement>('.flexlayout__tabset') ?? null;
  };

  const rememberWidth = (el: HTMLElement): void => {
    if (!originalWidths.has(el)) originalWidths.set(el, el.style.width);
  };

  const setWidth = (el: HTMLElement, width: number): void => {
    rememberWidth(el);
    const value = `${Math.round(width)}px`;
    if (el.style.width !== value) el.style.width = value;
  };

  const rememberLeft = (el: HTMLElement): void => {
    if (!originalLefts.has(el)) originalLefts.set(el, el.style.left);
  };

  const setLeft = (el: HTMLElement, left: number): void => {
    rememberLeft(el);
    const value = `${Math.round(left)}px`;
    if (el.style.left !== value) el.style.left = value;
  };

  const restorePaneStyles = (): void => {
    for (const [el, width] of originalWidths) el.style.width = width;
    for (const [el, left] of originalLefts) el.style.left = left;
    originalWidths.clear();
    originalLefts.clear();
  };

  const isPane = (el: Element): el is HTMLElement =>
    el instanceof HTMLElement &&
    (el.classList.contains('flexlayout__tabset') || el.classList.contains('flexlayout__tab'));

  const styleNumber = (el: HTMLElement, key: 'left' | 'top' | 'width' | 'height'): number | null => {
    const value = parseFloat(el.style[key]);
    return Number.isFinite(value) ? value : null;
  };

  /**
   * Narrow every FlexLayout pane that occupies the left column during the
   * order-book row. A saved OKX workspace can stack the Buy/Sell form under
   * the chart, and that pane is wider than the chart tabset; shrinking only
   * the chart made the TradeCat pane cover the right side of that form.
   */
  const shrinkLeftColumn = (
    layout: HTMLElement,
    chartLeft: number,
    bookLeft: number,
    targetRight: number,
    bookTop: number,
    bookBottom: number,
  ): void => {
    for (const el of Array.from(layout.children)) {
      if (!isPane(el)) continue;
      const left = styleNumber(el, 'left');
      const width = styleNumber(el, 'width');
      const top = styleNumber(el, 'top');
      const height = styleNumber(el, 'height');
      if (left === null || width === null || top === null || height === null) continue;
      if (left < chartLeft - 1 || left >= bookLeft - 1) continue;
      // Only panes that share the order book's vertical row need narrowing.
      // This leaves the full-width lower row (Open orders, etc.) alone.
      if (!(top < bookBottom - 4 && top + height > bookTop + 1)) continue;

      rememberWidth(el);
      const original = parseFloat(originalWidths.get(el) ?? '');
      const maxWidth = Number.isFinite(original) ? original : width;
      const desired = Math.max(1, Math.min(maxWidth, targetRight - left));
      // Allow expanding back when the window gets wider again, but never
      // beyond the pane's own original width.
      if (Math.abs(desired - width) > 1) setWidth(el, desired);
    }
  };

  /** Move the native order-book tabset and all of its tab contents left. */
  const moveBookColumn = (layout: HTMLElement, book: HTMLElement, newLeft: number): void => {
    const oldLeft = styleNumber(book, 'left');
    const top = styleNumber(book, 'top');
    const height = styleNumber(book, 'height');
    setLeft(book, newLeft);
    if (oldLeft === null || top === null) return;

    for (const el of Array.from(layout.children)) {
      if (!(el instanceof HTMLElement) || !el.classList.contains('flexlayout__tab')) continue;
      const left = styleNumber(el, 'left');
      const tabTop = styleNumber(el, 'top');
      if (left === null || tabTop === null) continue;
      // Only this order-book row, not a widget stacked below it in the same
      // column. Tab contents start one tab bar below their tabset.
      const inBookRow = tabTop >= top - 1 && (height === null || tabTop < top + height - 1);
      if (Math.abs(left - oldLeft) < 1 && inBookRow) setLeft(el, newLeft);
    }
  };

  /** Left edge of the nearest pane to the right of the native order book. */
  const rightLimitFor = (layout: HTMLElement, bookRect: DOMRect, rootRect: DOMRect): number => {
    let limit = Math.min(rootRect.right, window.innerWidth);
    for (const el of Array.from(layout.children)) {
      if (!isPane(el)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;
      if (rect.left > bookRect.right + 1 && rect.left < limit) limit = rect.left;
    }
    return limit;
  };

  const hidePane = (): void => {
    if (paneApplied) restorePaneStyles();
    paneApplied = false;
    host.style.display = 'none';
  };

  const applyPane = (): boolean => {
    const root = document.querySelector<HTMLElement>('.flexlayout__layout');
    if (!root) {
      hidePane();
      return false;
    }
    if (root !== layoutRoot) {
      restorePaneStyles();
      layoutRoot = root;
    }
    const book = tabsetFor(/^Order book\b/i);
    const chart = tabsetFor(/^Chart\b/i);
    if (!book || !chart) {
      hidePane();
      return false;
    }
    if (host.parentElement !== root) root.appendChild(host);

    const rootRect = root.getBoundingClientRect();
    const bookRect = book.getBoundingClientRect();
    const chartRect = chart.getBoundingClientRect();
    const bookWidth = bookRect.width;
    const bookTop = styleNumber(book, 'top') ?? bookRect.top - rootRect.top;
    const bookHeight = styleNumber(book, 'height') ?? bookRect.height;
    const bookBottom = bookTop + bookHeight;

    const rightLimit = rightLimitFor(root, bookRect, rootRect);
    const available = rightLimit - chartRect.left;
    const maxPanel = available - MIN_CHART_WIDTH - bookWidth - GAP * 3;
    if (maxPanel < MIN_PANEL_WIDTH) {
      hidePane();
      return false;
    }

    const panelWidth = Math.min(PANEL_WIDTH, maxPanel);
    const chartWidth = available - bookWidth - panelWidth - GAP * 3;
    const rootLeft = rootRect.left;
    const chartLeft = chartRect.left - rootLeft;
    const newBookLeft = chartLeft + chartWidth + GAP;
    const targetRight = newBookLeft - GAP;

    shrinkLeftColumn(root, chartLeft, newBookLeft, targetRight, bookTop, bookBottom);
    moveBookColumn(root, book, newBookLeft);

    host.style.left = `${Math.round(newBookLeft + bookWidth + GAP)}px`;
    host.style.top = `${Math.round(bookTop)}px`;
    host.style.width = `${Math.round(panelWidth)}px`;
    host.style.height = `${Math.round(bookHeight)}px`;
    host.style.display = '';
    paneApplied = true;
    return true;
  };

  const updateRowCount = (): void => {
    const height = host.getBoundingClientRect().height;
    const book = tabsetFor(/^Order book\b/i);
    const bookRect = book?.getBoundingClientRect() ?? null;
    // Read the native canvas geometry: it changes with the user's workspace
    // height, so fixed spacers drift by a few pixels. Copy the ask/bid canvas
    // tops, the mid-price gap and the footer gap directly.
    const textCanvases = Array.from(
      document.querySelectorAll<HTMLCanvasElement>('canvas[class*="index_canvas"][class*="-text"]'),
    )
      .map((canvas) => canvas.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0)
      .sort((a, b) => a.top - b.top);
    const ask = textCanvases[0];
    const bid = textCanvases[1];

    if (bookRect && ask && bid) {
      const rowsStart = Math.max(HEADER_H, ask.top - bookRect.top);
      const colsTop = Math.max(0, rowsStart - HEADER_H - SUB_H - 16 - 6);
      colsEl.style.marginTop = `${Math.round(colsTop)}px`;

      const midHeight = Math.max(20, Math.min(70, bid.top - ask.bottom));
      midEl.style.height = `${Math.round(midHeight)}px`;

      const footerHeight = Math.max(24, bookRect.bottom - bid.bottom);
      footEl.style.height = `${Math.round(footerHeight)}px`;

      const bar = document.querySelector<HTMLElement>('[class*="index_buySellPk__"]');
      const barRect = bar?.getBoundingClientRect();
      if (barRect) {
        footEl.style.paddingTop = `${Math.max(0, Math.round(barRect.top - bid.bottom))}px`;
        footEl.style.paddingBottom = `${Math.max(0, Math.round(bookRect.bottom - barRect.bottom))}px`;
      }

      const nativeRows = Math.max(1, Math.round(ask.height / ROW_H));
      perSide = Math.min(MAX_ROWS, nativeRows);
      return;
    }

    const fit = Math.max(1, Math.floor((height - HEADER_H - SUB_H - COLS_H - MID_H - FOOTER_H) / (ROW_H * 2)));
    perSide = Math.max(1, Math.min(MAX_ROWS, fit));
  };

  const layout = (): void => {
    if (stopped) return;
    if (!applyPane()) return;
    updateRowCount();
    render();
  };

  const syncPair = (): void => {
    const pair = currentPair();
    if (!pair) {
      host.style.display = 'none';
      base = '';
      quote = '';
      resetFeed();
      return;
    }
    if (pair.base === base && pair.quote === quote) return;
    base = pair.base;
    quote = pair.quote;
    resetFeed();
    lastMid = 0;
    connect(pair);
    if (fallbackTimer) clearTimeout(fallbackTimer);
    fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
    schedule();
  };

  // --- interactions -------------------------------------------------------

  panel.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!target) return;
    const action = target.dataset['act'];
    if (action === 'refresh') {
      resetFeed();
      if (base && quote) connect({ base, quote });
      if (fallbackTimer) clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
      void loadRest();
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
    layoutTimer = setInterval(layout, 800);
    if (fallbackTimer) clearTimeout(fallbackTimer);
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
      stoppedFeed = true;
      listeners.delete(onDepth);
      window.removeEventListener('resize', layout);
      window.removeEventListener('scroll', layout, { capture: true });
      if (pollTimer) clearInterval(pollTimer);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (layoutTimer) clearInterval(layoutTimer);
      closeSocket();
      restorePaneStyles();
      splitterStyle.remove();
      host.remove();
    },
    describe: () => {
      const depth = latest ?? restDepth;
      const rows = depth ? Math.min(depth.a.length, perSide) + Math.min(depth.b.length, perSide) : 0;
      const sample = sellRows[Math.max(0, perSide - 1)]?.el.textContent?.trim().replace(/\s+/g, ' ') ?? '';
      return { adapter: 'okx:converted-book', rows, sample: sample ? [sample] : [] };
    },
  };
}
