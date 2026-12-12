/** Bitget-only runtime: no other exchange module is imported. */
import { bitgetAdapter } from '../exchanges/bitget';
import { getBitgetCoinInfo } from '../coininfo/bitget';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const bitgetRuntime: SiteRuntime = {
  site: () => 'bitget',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: bitgetAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getBitgetCoinInfo(coin, force),
  showPanel: () => true,
};
