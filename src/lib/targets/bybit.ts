/** Bybit-only runtime: imports its canvas hook, not the DOM engine. */
import { installBybitDepthHook, mountBybitBook } from '../bybit';
import { getBybitCoinInfo } from '../coininfo/bybit';
import type { SiteRuntime } from '../runtime';

export const bybitRuntime: SiteRuntime = {
  site: () => 'bybit',
  installEarlyHook: () => installBybitDepthHook(),
  mountBook: () => mountBybitBook(),
  getCoinInfo: (_site, coin, force) => getBybitCoinInfo(coin, force),
  showPanel: () => true,
};
