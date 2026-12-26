/**
 * Build-time exchange manifest.
 *
 * Pure data: `build.ts` imports this to generate one userscript per exchange,
 * and the docs site can derive its install table from the same source. Keep the
 * ids in sync with `SiteId` in `../site.ts`; the type import below makes a
 * typo a compile error.
 */
import type { SiteId } from '../site';

export interface SiteFeatures {
  /** DOM orderbook cells the overlay engine can attach to. */
  dom: boolean;
  /** Canvas orderbook fed by a worker/WebSocket hook. */
  canvas: boolean;
  /** Compact fee/margin HUD instead of an orderbook conversion. */
  simple: boolean;
}

export interface SiteDefinition {
  id: Exclude<SiteId, 'generic'>;
  label: string;
  /** Release asset / dist filename. Must stay stable for @updateURL. */
  output: string;
  matches: string[];
  connects: string[];
  features: SiteFeatures;
  /** Short, site-specific description used in the userscript metadata. */
  description: string;
}

const DOM: SiteFeatures = { dom: true, canvas: false, simple: false };
const CANVAS: SiteFeatures = { dom: false, canvas: true, simple: false };
const SIMPLE: SiteFeatures = { dom: false, canvas: false, simple: true };
/** Deposit/withdraw panel only: the prices are already in rupiah. */
const PANEL: SiteFeatures = { dom: false, canvas: false, simple: false };

export const EXCHANGE_SITES: readonly SiteDefinition[] = [
  {
    id: 'gate',
    label: 'Gate',
    output: 'tradecat-idr-gate.user.js',
    matches: [
      'https://www.gate.com/trade/*',
      'https://gate.com/trade/*',
      'https://www.gate.io/trade/*',
      'https://gate.io/trade/*',
    ],
    connects: ['api.gateio.ws'],
    features: DOM,
    description:
      'IDR price and total beside every Gate spot orderbook row, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'mexc',
    label: 'MEXC',
    output: 'tradecat-idr-mexc.user.js',
    matches: [
      'https://www.mexc.com/exchange/*',
      'https://mexc.com/exchange/*',
      'https://www.mexc.fm/exchange/*',
      'https://mexc.fm/exchange/*',
    ],
    connects: ['www.mexc.fm', 'www.mexc.com', 'api.mexc.com'],
    features: DOM,
    description:
      'IDR price and total beside every MEXC spot orderbook row, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'binance',
    label: 'Binance',
    output: 'tradecat-idr-binance.user.js',
    matches: ['https://www.binance.com/trade/*', 'https://www.binance.com/*/trade/*'],
    connects: ['www.binance.com', 'api.binance.com'],
    features: DOM,
    description:
      'IDR price and total beside every Binance spot orderbook row, following Amount/Cumulative mode, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'kucoin',
    label: 'KuCoin',
    output: 'tradecat-idr-kucoin.user.js',
    matches: ['https://www.kucoin.com/trade/*', 'https://www.kucoin.com/*/trade/*'],
    connects: ['api.kucoin.com'],
    features: DOM,
    description:
      'IDR price and total beside every KuCoin spot orderbook row, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'bybit',
    label: 'Bybit',
    output: 'tradecat-idr-bybit.user.js',
    matches: ['https://www.bybit.com/trade/spot/*', 'https://www.bybit.com/*/trade/spot/*'],
    connects: ['api.bybit.com', 'api2.bybit.com'],
    features: CANVAS,
    description:
      'A converted IDR orderbook twin for Bybit spot, fed by Bybit’s own depth worker and styled like the native panel, plus deposit/withdraw status. Install the TradeCat rate updater first.',
  },
  {
    id: 'okx',
    label: 'OKX',
    output: 'tradecat-idr-okx.user.js',
    matches: ['https://www.okx.com/trade-spot/*', 'https://www.okx.com/trade-margin/*'],
    connects: ['www.okx.com'],
    features: CANVAS,
    description:
      'A converted IDR orderbook twin for OKX spot and margin, fed by OKX’s public books feed and aligned with the native canvas, plus deposit/withdraw status. Install the TradeCat rate updater first.',
  },
  {
    id: 'bitget',
    label: 'Bitget',
    output: 'tradecat-idr-bitget.user.js',
    matches: ['https://www.bitget.com/spot/*', 'https://www.bitget.com/*/spot/*'],
    connects: ['api.bitget.com'],
    features: DOM,
    description:
      'IDR price and total beside every Bitget spot orderbook row, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'lbank',
    label: 'LBank',
    output: 'tradecat-idr-lbank.user.js',
    matches: [
      'https://www.lbank.com/trade/*',
      'https://www.lbank.com/*/trade/*',
      // LBank serves the same spot pair at /spot/<coin>_usdt as well.
      'https://www.lbank.com/spot/*',
      'https://lbank.com/trade/*',
      'https://lbank.com/spot/*',
      'https://www.lbank.info/trade/*',
      'https://lbank.info/trade/*',
      'https://www.lbkpro.net/trade/*',
      'https://lbkpro.net/trade/*',
      'https://www.lbk.pub/trade/*',
      'https://lbk.pub/trade/*',
    ],
    connects: ['api.lbkex.com', 'www.lbank.com'],
    features: CANVAS,
    description:
      'A converted IDR orderbook twin for LBank spot, fed by LBank’s own worker render rows and aligned with the native canvas, plus deposit/withdraw status. Install the TradeCat rate updater first.',
  },
  {
    id: 'htx',
    label: 'HTX',
    output: 'tradecat-idr-htx.user.js',
    matches: ['https://www.htx.com/trade/*', 'https://www.htx.com/*/trade/*'],
    connects: ['api.huobi.pro'],
    features: DOM,
    description:
      'IDR price and total beside every HTX (Huobi) spot orderbook row, plus deposit/withdraw status per chain. Install the TradeCat rate updater first.',
  },
  {
    id: 'indodax',
    label: 'Indodax',
    output: 'tradecat-idr-indodax.user.js',
    matches: [
      'https://indodax.com/market/*',
      'https://indodax.com/trade/*',
      'https://www.indodax.com/market/*',
      'https://www.indodax.com/trade/*',
    ],
    connects: ['indodax.com'],
    features: SIMPLE,
    description:
      'Compact Indodax readout with the withdrawal fee in rupiah and the 1% break-even margin. Prices are already IDR, so no conversion is added. Install the TradeCat rate updater first.',
  },
  {
    id: 'mobee',
    label: 'Mobee',
    output: 'tradecat-idr-mobee.user.js',
    // www.mobee.com redirects here; /en/ is the English UI. The market list opens
    // a pair without a page load, so the script must already be there. The panel
    // stays hidden, and requests nothing, until the URL is a /spot-trade/ pair.
    matches: ['https://mobee.com/app*', 'https://mobee.com/*/app*'],
    connects: ['api.mobee.com'],
    features: PANEL,
    description:
      'Deposit/withdraw status for every network of the current Mobee coin, with withdrawal fees in rupiah. Prices are already IDR, so no conversion is added. Install the TradeCat rate updater first.',
  },
  {
    id: 'tokocrypto',
    label: 'Tokocrypto',
    output: 'tradecat-idr-tokocrypto.user.js',
    matches: ['https://www.tokocrypto.com/trade/*', 'https://www.tokocrypto.com/*/trade/*'],
    connects: ['www.tokocrypto.com'],
    features: PANEL,
    description:
      'Deposit/withdraw status per network for Tokocrypto, with each withdrawal fee in rupiah and quick Deposit/Withdraw buttons. Prices are already IDR, so no conversion is added. Install the TradeCat rate updater first.',
  },
  {
    id: 'reku',
    label: 'Reku',
    output: 'tradecat-idr-reku.user.js',
    // The home page and market list open a pair without a page load, so the
    // script must already be there. The panel stays hidden, and requests
    // nothing, until the URL is a /trade/ pair.
    matches: ['https://reku.id/*'],
    connects: ['api.reku.id'],
    features: PANEL,
    description:
      'Deposit/withdraw status for the current Reku coin and the withdrawal fee of every network in rupiah. Prices are already IDR, so no conversion is added. Install the TradeCat rate updater first.',
  },
];

export const FULL_OUTPUT = 'tradecat-idr.user.js';
export const RATE_UPDATER_OUTPUT = 'tradecat-rate-updater.user.js';

/** Hosts every build may contact: the shared rate sources. */
export const COMMON_CONNECTS: readonly string[] = ['indodax.com', 'api.coingecko.com'];

export function siteById(id: string): SiteDefinition | undefined {
  return EXCHANGE_SITES.find((site) => site.id === id);
}

export function fullMatches(): string[] {
  return unique(EXCHANGE_SITES.flatMap((site) => site.matches));
}

export function fullConnects(): string[] {
  return unique([...COMMON_CONNECTS, ...EXCHANGE_SITES.flatMap((site) => site.connects)]);
}

export function siteConnects(site: SiteDefinition): string[] {
  return unique([...COMMON_CONNECTS, ...site.connects]);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
