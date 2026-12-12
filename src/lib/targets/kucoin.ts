/** Kucoin-only runtime: no other exchange module is imported. */
import { kucoinAdapter } from '../exchanges/kucoin';
import { getKucoinCoinInfo } from '../coininfo/kucoin';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const kucoinRuntime: SiteRuntime = {
  site: () => 'kucoin',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: kucoinAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getKucoinCoinInfo(coin, force),
  showPanel: () => true,
};
