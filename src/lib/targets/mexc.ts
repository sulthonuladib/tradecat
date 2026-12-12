/** Mexc-only runtime: no other exchange module is imported. */
import { mexcAdapter } from '../exchanges/mexc';
import { getMexcCoinInfo } from '../coininfo/mexc';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const mexcRuntime: SiteRuntime = {
  site: () => 'mexc',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: mexcAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getMexcCoinInfo(coin, force),
  showPanel: () => true,
};
