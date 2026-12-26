/** HTX-only runtime: no other exchange module is imported. */
import { htxAdapter } from '../exchanges/htx';
import { getHtxCoinInfo } from '../coininfo/htx';
import { startOrderbook } from '../orderbook';
import type { SiteRuntime } from '../runtime';

export const htxRuntime: SiteRuntime = {
  site: () => 'htx',
  mountBook: ({ getRate, getConfig }) =>
    startOrderbook({ adapter: htxAdapter, getRate, getConfig }),
  getCoinInfo: (_site, coin, force) => getHtxCoinInfo(coin, force),
  showPanel: () => true,
};
