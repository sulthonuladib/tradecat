/** Shared coin-info types, cache, and payload helpers. */
import { getStored, setStored } from '../store';
import type { SiteId } from '../site';

export interface ChainInfo {
  name: string;
  deposit: boolean;
  withdraw: boolean;
  depositDelayed: boolean;
  withdrawDelayed: boolean;
  /** Fixed withdrawal fee, in coin units. */
  fee: number | null;
  /** Percentage part of the fee, if the exchange charges one. */
  feePercent: number | null;
  minWithdraw: number | null;
  maxWithdraw: number | null;
}

export interface CoinInfo {
  coin: string;
  deposit: boolean;
  withdraw: boolean;
  chains: ChainInfo[];
  /** Price of one coin in USDT, used to value the withdrawal fee. */
  priceUsdt: number | null;
  source: string;
  updatedAt: number;
  /** True when the exchange answered "log in" for the fee/status endpoint. */
  needsLogin: boolean;
  error?: string;
}

export const CACHE_TTL = 10 * 60 * 1000;
const CACHE_PREFIX = 'coininfo.v3';

export const cacheKey = (site: SiteId, coin: string): string => `${CACHE_PREFIX}.${site}.${coin}`;

export const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function asBool(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return !/^(false|0|off|disabled?|no)$/i.test(value.trim());
  return fallback;
}

/** Some payloads send an array, some a map keyed by name/id. */
export function listOf(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value as Record<string, any>);
  return [];
}

export function chainNameOf(chain: any): string {
  return String(chain?.chainName ?? chain?.chain ?? chain?.network ?? chain?.name ?? '').trim().toUpperCase();
}

export function coinsDeposit(chains: ChainInfo[], fallback = true): boolean {
  return chains.length ? chains.some((chain) => chain.deposit) : fallback;
}

export function coinsWithdraw(chains: ChainInfo[], fallback = true): boolean {
  return chains.length ? chains.some((chain) => chain.withdraw) : fallback;
}

export function readCache(site: SiteId, coin: string): CoinInfo | null {
  const cached = getStored<CoinInfo | null>(cacheKey(site, coin), null);
  if (!cached || !cached.updatedAt) return null;
  if (Date.now() - cached.updatedAt > CACHE_TTL) return null;
  return cached;
}

export function writeCache(site: SiteId, coin: string, info: CoinInfo): void {
  setStored(cacheKey(site, coin), info);
}

export function unavailable(coin: string, message: string): CoinInfo {
  return {
    coin,
    deposit: true,
    withdraw: true,
    chains: [],
    priceUsdt: null,
    source: 'unavailable',
    updatedAt: Date.now(),
    needsLogin: false,
    error: message,
  };
}
