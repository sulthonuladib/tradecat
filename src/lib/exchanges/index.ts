import { detectSite, type SiteId } from '../site';
import { binanceAdapter } from './binance';
import { bitgetAdapter } from './bitget';
import { gateAdapter } from './gate';
import { genericAdapter } from './generic';
import { htxAdapter } from './htx';
import { kucoinAdapter } from './kucoin';
import { mexcAdapter } from './mexc';
import type { ExchangeAdapter } from './types';

/** Sites without a DOM orderbook (Bybit/OKX canvas, Indodax simple mode, Mobee/Tokocrypto/Reku panel only) are absent. */
export const ADAPTERS: Partial<Record<SiteId, ExchangeAdapter>> = {
  gate: gateAdapter,
  mexc: mexcAdapter,
  binance: binanceAdapter,
  kucoin: kucoinAdapter,
  bitget: bitgetAdapter,
  htx: htxAdapter,
  generic: genericAdapter,
};

/** Adapter for the current host (or the one explicitly forced by the caller). */
export function adapterFor(site: SiteId | undefined = detectSite()): ExchangeAdapter {
  return ADAPTERS[site] ?? genericAdapter;
}

export type { ExchangeAdapter } from './types';
