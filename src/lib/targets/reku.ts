/** Reku-only runtime: the deposit/withdraw panel. Its books are already in rupiah. */
import { getRekuCoinInfo } from '../coininfo/reku';
import type { SiteRuntime } from '../runtime';

export const rekuRuntime: SiteRuntime = {
  site: () => 'reku',
  mountBook: () => null,
  getCoinInfo: (_site, coin, force) => getRekuCoinInfo(coin, force),
  showPanel: () => true,
};
