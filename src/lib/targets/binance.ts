/** Binance-only runtime: no other exchange module is imported. */
import { binanceAdapter } from '../exchanges/binance';
import { getBinanceCoinInfo } from '../coininfo/binance';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const binanceRuntime: SiteRuntime = {
  site: () => 'binance',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: binanceAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getBinanceCoinInfo(coin, force),
  showPanel: () => true,
};
