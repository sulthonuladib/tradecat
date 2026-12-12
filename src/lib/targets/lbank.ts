/** LBank-only runtime: imports its worker hook, not the DOM engine. */
import { installLbankDepthHook, mountLbankBook } from '../lbank';
import { getLbankCoinInfo } from '../coininfo/lbank';
import type { SiteRuntime } from '../runtime';

export const lbankRuntime: SiteRuntime = {
  site: () => 'lbank',
  installEarlyHook: () => installLbankDepthHook(),
  mountBook: ({ getConfig }) => mountLbankBook({ getConfig }),
  getCoinInfo: (_site, coin, force) => getLbankCoinInfo(coin, force),
  showPanel: () => true,
};
