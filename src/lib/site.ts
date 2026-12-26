/** Site detection + URL helpers. */

export type SiteId =
  | 'gate'
  | 'mexc'
  | 'binance'
  | 'kucoin'
  | 'bybit'
  | 'okx'
  | 'bitget'
  | 'lbank'
  | 'htx'
  | 'indodax'
  | 'mobee'
  | 'tokocrypto'
  | 'reku'
  | 'generic';

const FORCED: ReadonlyArray<SiteId> = [
  'gate',
  'mexc',
  'binance',
  'kucoin',
  'bybit',
  'okx',
  'bitget',
  'lbank',
  'htx',
  'indodax',
  'mobee',
  'tokocrypto',
  'reku',
];

export function detectSite(host: string = location.hostname): SiteId {
  // Tests and the live-check harness force a site at runtime.
  const forced = (globalThis as any).__TRADECAT_SITE__ as SiteId | undefined;
  if (forced && FORCED.includes(forced)) return forced;

  // Per-exchange bundles bake their site in at build time, so a mirror or a
  // local fixture resolves to the same exchange without relying on @match.
  const baked = typeof __TRADECAT_TARGET_SITE__ === 'string' ? __TRADECAT_TARGET_SITE__ : '';
  if (baked && FORCED.includes(baked as SiteId)) return baked as SiteId;

  if (/(^|\.)gate\.(com|io)$/.test(host)) return 'gate';
  if (/(^|\.)mexc\.(com|fm)$/.test(host)) return 'mexc';
  if (/(^|\.)binance\.com$/.test(host)) return 'binance';
  if (/(^|\.)kucoin\.com$/.test(host)) return 'kucoin';
  if (/(^|\.)bybit\.com$/.test(host)) return 'bybit';
  if (/(^|\.)okx\.com$/.test(host)) return 'okx';
  if (/(^|\.)bitget\.com$/.test(host)) return 'bitget';
  if (/(^|\.)(lbank\.(com|info)|lbkpro\.net|lbk\.pub)$/.test(host)) return 'lbank';
  if (/(^|\.)htx\.com$/.test(host)) return 'htx';
  if (/(^|\.)indodax\.com$/.test(host)) return 'indodax';
  if (/(^|\.)mobee\.com$/.test(host)) return 'mobee';
  if (/(^|\.)tokocrypto\.com$/.test(host)) return 'tokocrypto';
  if (/(^|\.)reku\.id$/.test(host)) return 'reku';
  return 'generic';
}

/**
 * Exchanges that only need a small fee / margin readout instead of the full
 * orderbook conversion. Indodax prices are already in rupiah, so converting
 * them makes no sense; the useful numbers are the withdrawal fee and the 1%
 * spread.
 */
export function isSimpleSite(site: SiteId): boolean {
  return site === 'indodax';
}

/**
 * Exchanges that quote in rupiah but publish deposit/withdraw status and
 * per-network fees (Mobee, Tokocrypto, Reku): no orderbook conversion, only the standard panel.
 */
export function isPanelOnlySite(site: SiteId): boolean {
  return site === 'mobee' || site === 'tokocrypto' || site === 'reku';
}

/**
 * Exchanges whose orderbook is drawn on a `<canvas>` (Bybit spot, OKX spot,
 * LBank spot), so the DOM overlay engine has nothing to attach to. Those get a
 * converted orderbook panel fed by the exchange's own depth feed instead.
 */
export function usesApiBook(site: SiteId): boolean {
  return site === 'bybit' || site === 'okx' || site === 'lbank';
}

export interface Pair {
  base: string;
  quote: string;
}

const QUOTES = ['USDT', 'IDR', 'BTC', 'USDC', 'BUSD', 'ETH'];

/** BTC_USDT / BTC-USDT / /trade/spot/BTC/USDT / BTCIDR from the trade URL. */
export function currentPair(path: string = location.pathname): Pair | null {
  // HTX's fiat pages (/en-us/fiat-crypto/trade/buy-usdt) are not a BUY/USDT pair.
  if (/\/fiat-crypto\//i.test(path)) return null;

  // OKX uses /trade-spot/BTC-USDT (and /trade-margin, /trade-swap).
  const okx = path.match(/\/trade-(?:spot|margin)\/([A-Za-z0-9]{1,20})[_-]([A-Za-z0-9]{1,12})/i);
  if (okx?.[1] && okx[2]) {
    return { base: okx[1].toUpperCase(), quote: okx[2].toUpperCase() };
  }

  // Bybit puts the pair in two path segments: /en/trade/spot/BTC/USDT
  const bybit = path.match(/\/trade\/(?:spot|linear|inverse)\/([A-Za-z0-9]{1,16})\/([A-Za-z0-9]{1,12})/);
  if (bybit?.[1] && bybit[2]) {
    return { base: bybit[1].toUpperCase(), quote: bybit[2].toUpperCase() };
  }

  // Mobee: /app/spot-trade/ADA-IDR
  const match = path.match(/\/(?:trade|spot-trade|exchange|spot|market)\/([A-Za-z0-9]{1,16})[_-]([A-Za-z0-9]{1,12})/);
  if (match?.[1] && match[2]) {
    return { base: match[1].toUpperCase(), quote: match[2].toUpperCase() };
  }

  // Indodax concatenates the pair (/market/BTCIDR); Bitget uses /spot/BTCUSDT.
  const compact = path.match(/\/(?:trade|market|spot)\/([A-Za-z0-9]{2,20})(?:\/index\.html)?\/?$/);
  const symbol = compact?.[1]?.toUpperCase();
  if (symbol && /^[A-Z0-9]+$/.test(symbol)) {
    for (const quote of QUOTES) {
      if (symbol.length > quote.length && symbol.endsWith(quote)) {
        return { base: symbol.slice(0, -quote.length), quote };
      }
    }
  }

  return null;
}

function origin(fallback: string): string {
  return location.origin && location.origin !== 'null' ? location.origin : fallback;
}

/** HTX's wallet pages answer 404 without a locale, while /trade/ works without one. */
function htxLocale(): string {
  return location.pathname?.match(/^\/([a-z]{2}-[a-z]{2})\//i)?.[1] ?? 'en-us';
}

export function depositUrl(site: SiteId, coin: string): string {
  const base = origin('https://www.gate.com');
  if (site === 'gate') return `${base}/myaccount/deposit/${coin}`;
  if (site === 'mexc') return `${base}/assets/deposit/${coin}`;
  if (site === 'binance') return `${base}/my/wallet/deposit`;
  // KuCoin's deposit page is /assets/coin; /assets/deposit renders Not Found.
  if (site === 'kucoin') return `${base}/assets/coin`;
  if (site === 'bybit') return `${base}/en/assets/deposit`;
  if (site === 'okx') return `${base}/balance/recharge`;
  if (site === 'bitget') return `${base}/asset/deposit`;
  if (site === 'lbank') return `${base}/wallet/account/main/deposit/crypto/${encodeURIComponent(coin.toLowerCase())}`;
  if (site === 'htx') return `${base}/${htxLocale()}/finance/deposit/${encodeURIComponent(coin.toLowerCase())}/`;
  // Mobee opens a dialog on the wallet page; the coin is chosen inside it.
  if (site === 'mobee') return `${base}/app/wallet?open=deposit`;
  if (site === 'tokocrypto') return `${base}/id/my/wallet/crypto/deposit/${encodeURIComponent(coin.toUpperCase())}`;
  // Reku's Terima / Kirim dialogs open from the wallet page and have no URL of their own.
  if (site === 'reku') return `${base}/wallet`;
  return '';
}

export function withdrawUrl(site: SiteId, coin: string): string {
  const base = origin('https://www.gate.com');
  if (site === 'gate') return `${base}/myaccount/withdraw/${coin}`;
  if (site === 'mexc') return `${base}/assets/withdraw/${coin}`;
  if (site === 'binance') return `${base}/my/wallet/withdraw`;
  if (site === 'kucoin') return `${base}/assets/withdraw`;
  if (site === 'bybit') return `${base}/en/assets/withdraw`;
  if (site === 'okx') return `${base}/balance/withdraw`;
  if (site === 'bitget') return `${base}/asset/withdraw`;
  if (site === 'lbank') return `${base}/wallet/account/main/withdrawal/crypto/${encodeURIComponent(coin.toLowerCase())}`;
  if (site === 'htx') return `${base}/${htxLocale()}/finance/withdraw/${encodeURIComponent(coin.toLowerCase())}/`;
  if (site === 'mobee') return `${base}/app/wallet?open=withdraw`;
  if (site === 'tokocrypto') return `${base}/id/my/wallet/crypto/withdrawal/${encodeURIComponent(coin.toUpperCase())}`;
  if (site === 'reku') return `${base}/wallet`;
  return '';
}
