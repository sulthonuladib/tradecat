/** OKX-only runtime: imports its canvas feed, not the DOM engine. */
import { mountOkxBook } from '../okx';
import { getOkxCoinInfo } from '../coininfo/okx';
import type { SiteRuntime } from '../runtime';

export const okxRuntime: SiteRuntime = {
  site: () => 'okx',
  mountBook: () => mountOkxBook(),
  getCoinInfo: (_site, coin, force) => getOkxCoinInfo(coin, force),
  showPanel: () => true,
};
