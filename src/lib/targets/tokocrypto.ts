/**
 * Tokocrypto-only runtime: the standard deposit/withdraw panel, nothing else.
 * Its book already quotes rupiah, so there is no orderbook conversion.
 */
import { getTokocryptoCoinInfo } from '../coininfo/tokocrypto';
import type { SiteRuntime } from '../runtime';

export const tokocryptoRuntime: SiteRuntime = {
  site: () => 'tokocrypto',
  mountBook: () => null,
  getCoinInfo: (_site, coin, force) => getTokocryptoCoinInfo(coin, force),
  showPanel: () => true,
};
