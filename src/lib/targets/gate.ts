/** Gate-only runtime: no other exchange module is imported. */
import { gateAdapter } from '../exchanges/gate';
import { getGateCoinInfo } from '../coininfo/gate';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const gateRuntime: SiteRuntime = {
  site: () => 'gate',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: gateAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getGateCoinInfo(coin, force),
  showPanel: () => true,
};
