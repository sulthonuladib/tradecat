/** Indodax-only runtime: the simple HUD, no orderbook or coin provider. */
import { unavailable } from '../coininfo/common';
import { mountSimpleHud } from '../simple';
import type { SiteRuntime } from '../runtime';

export const indodaxRuntime: SiteRuntime = {
  site: () => 'indodax',
  mountBook: ({ getSimpleConfig }) => mountSimpleHud({ getConfig: getSimpleConfig }),
  getCoinInfo: async (_site, coin) => unavailable(coin, 'Indodax uses the simple readout'),
  showPanel: () => false,
};
