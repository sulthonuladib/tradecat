/** Full runtime: the only bundle that imports every exchange. */
import { ADAPTERS } from '../exchanges';
import { genericAdapter } from '../exchanges/generic';
import { getCoinInfo } from '../coininfo';
import { detectSite, isPanelOnlySite } from '../site';
import { startOrderbook } from '../orderbook';
import { mountSimpleHud } from '../simple';
import { installBybitDepthHook, mountBybitBook } from '../bybit';
import { mountOkxBook } from '../okx';
import { installLbankDepthHook, mountLbankBook } from '../lbank';
import type { SiteRuntime } from '../runtime';

export const fullRuntime: SiteRuntime = {
  site: () => detectSite(),

  installEarlyHook() {
    const site = detectSite();
    if (site === 'bybit') installBybitDepthHook();
    if (site === 'lbank') installLbankDepthHook();
  },

  mountBook({ getRate, getConfig, getSimpleConfig }) {
    const site = detectSite();
    if (site === 'indodax') return mountSimpleHud({ getConfig: getSimpleConfig });
    // Rupiah-quoted books (Mobee, Tokocrypto, Reku): nothing to convert, the panel is the whole UI.
    if (isPanelOnlySite(site)) return null;
    if (site === 'bybit') return mountBybitBook();
    if (site === 'okx') return mountOkxBook();
    if (site === 'lbank') return mountLbankBook({ getConfig });
    return startOrderbook({ adapter: ADAPTERS[site] ?? genericAdapter, getRate, getConfig });
  },

  getCoinInfo,
  showPanel: () => detectSite() !== 'indodax',
};
