/** Shared contract between the entry file and a per-exchange runtime. */
import type { CoinInfo } from './coininfo/common';
import type { OrderbookConfig } from './orderbook';
import type { SiteId } from './site';

export interface DebugInfo {
  adapter: string;
  rows: number;
  sample: string[];
}

/** A converted DOM book, a canvas twin, or the Indodax HUD. */
export interface BookHandle {
  refresh(): void;
  describe(): DebugInfo;
}

export interface RuntimeOptions {
  getRate: () => number;
  getConfig: () => OrderbookConfig;
  getSimpleConfig: () => { position: string };
}

export interface SiteRuntime {
  /** Fixed for per-exchange builds; host-detected for the full script. */
  site(): SiteId;
  /**
   * Hooks that must run before the page creates its workers (Bybit, LBank).
   * Called synchronously when the entry module evaluates, not after DOM ready.
   */
  installEarlyHook?(): void;
  /** Mount the site's converted book/HUD. This is where the split happens. */
  mountBook(options: RuntimeOptions): BookHandle | null;
  /** Coin providers are injected so a per-site bundle only imports its own. */
  getCoinInfo?: (site: SiteId, coin: string, force?: boolean) => Promise<CoinInfo>;
  /** Indodax uses the simple HUD instead of the deposit/withdraw panel. */
  showPanel(): boolean;
}
