/** Coin-info provider: tokocrypto. Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import { currentRate } from '../rate';
import {
  coinsDeposit,
  coinsWithdraw,
  num,
  readCache,
  unavailable,
  writeCache,
  type ChainInfo,
  type CoinInfo,
} from './common';

// --- tokocrypto ----------------------------------------------------------

/**
 * Normalise one asset of Tokocrypto's public asset config:
 *
 *   GET www.tokocrypto.com/v1/capital/configs?legalMoney=0
 *     -> { code: 0, data: { list: [{ asset, depositEnable, withdrawEnable,
 *          networks: [{ network, networkName, depositEnable, withdrawEnable,
 *          withdrawFee, withdrawMin, withdrawMax }] }] } }
 *
 * The same list feeds the deposit and withdrawal "Pilih jaringan" pickers, and
 * its fees match the picker (BTC: BSC 0.00000029, BTC 0.00002, ETH 0.0000064).
 * Chains are named by `networkName` ("BNB Smart Chain (BEP20)"), like the
 * picker. `depositDesc` / `withdrawDesc` carry maintenance text even on open
 * networks, so only the numeric flags decide the status.
 */
export function tokocryptoInfoFrom(body: any, coin: string): CoinInfo {
  const symbol = coin.toUpperCase();
  const list = Array.isArray(body?.data?.list) ? body.data.list : [];
  const asset = list.find((row: any) => String(row?.asset ?? '').toUpperCase() === symbol);

  if (!asset) {
    const info = unavailable(coin, 'Coin is not listed on Tokocrypto');
    info.source = 'tokocrypto:capital/configs';
    return info;
  }

  const on = (value: unknown): boolean => num(value) === 1 || value === true;
  const chains: ChainInfo[] = [];
  for (const raw of Array.isArray(asset.networks) ? asset.networks : []) {
    const name = String(raw?.networkName ?? raw?.network ?? '').trim();
    if (!name) continue;
    chains.push({
      name,
      deposit: on(raw?.depositEnable),
      withdraw: on(raw?.withdrawEnable),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.withdrawFee),
      feePercent: null,
      minWithdraw: num(raw?.withdrawMin),
      maxWithdraw: num(raw?.withdrawMax),
    });
  }

  // The coin-level flag can stay on while every network is closed.
  return {
    coin,
    deposit: on(asset.depositEnable) && coinsDeposit(chains),
    withdraw: on(asset.withdrawEnable) && coinsWithdraw(chains),
    chains,
    priceUsdt: null,
    source: 'tokocrypto:capital/configs',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}

// --- fetching ------------------------------------------------------------

const CONFIGS_URL = 'https://www.tokocrypto.com/v1/capital/configs?legalMoney=0';
/**
 * Last trade of a pair. Unlike the Binance-style www.tokocrypto.asia ticker,
 * which only knows type-1 pairs, this serves every pair, including the type-3
 * IDR-only listings such as DRX_IDR.
 */
const TRADES_URL = (symbol: string): string =>
  `https://www.tokocrypto.com/open/v1/market/agg-trades?symbol=${encodeURIComponent(symbol)}&limit=1`;
const CONFIGS_TTL = 10 * 60 * 1000;

/** There is no per-asset filter: the whole list (~86 kB gzipped) is shared across coins. */
let configs: { at: number; body: Promise<any> } | null = null;

async function fetchConfigs(): Promise<any> {
  // Same-origin on the exchange itself; GM elsewhere (fixtures, the full script on a mirror).
  if (typeof fetch === 'function' && /(^|\.)tokocrypto\.com$/.test(location.hostname)) {
    const response = await fetch('/v1/capital/configs?legalMoney=0', { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`HTTP ${response.status} for capital/configs`);
    return response.json();
  }
  return requestJson(CONFIGS_URL, 20000);
}

function configsBody(force: boolean): Promise<any> {
  if (!force && configs && Date.now() - configs.at < CONFIGS_TTL) return configs.body;
  const body = fetchConfigs().then((value) => {
    if (String(value?.code) !== '0' || !Array.isArray(value?.data?.list)) {
      throw new Error(`capital/configs answered ${value?.code} ${value?.msg ?? ''}`);
    }
    return value;
  });
  configs = { at: Date.now(), body };
  // A failed request must not stay cached for ten minutes.
  body.catch(() => {
    if (configs?.body === body) configs = null;
  });
  return body;
}

async function lastTrade(symbol: string): Promise<number | null> {
  const raw = await requestJson<any>(TRADES_URL(symbol), 8000);
  if (String(raw?.code) !== '0') return null;
  return num(raw?.data?.list?.[0]?.p);
}

/**
 * USDT price for the fee readout. Tokocrypto is an IDR market and many coins
 * only trade against IDR (DRX), so the IDR price is divided by the shared
 * rate; the panel multiplies it back, which values the fee at the exchange's
 * own rupiah price.
 */
async function tokocryptoPriceUsdt(coin: string): Promise<number | null> {
  const symbol = coin.toUpperCase();
  if (symbol === 'USDT') return 1;
  try {
    const idr = await lastTrade(`${symbol}_IDR`);
    const rate = currentRate().rate;
    if (idr && rate) return idr / rate;
  } catch (error) {
    log('tokocrypto IDR price failed', error);
  }
  try {
    return await lastTrade(`${symbol}_USDT`);
  } catch {
    return null;
  }
}

export async function getTokocryptoCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('tokocrypto', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await configsBody(force);
  } catch (error) {
    log('tokocrypto capital/configs failed', error);
    return unavailable(coin, 'Tokocrypto asset API unreachable');
  }

  const info = tokocryptoInfoFrom(body, coin);
  if (!info.error) info.priceUsdt = await tokocryptoPriceUsdt(coin);
  writeCache('tokocrypto', coin, info);
  return info;
}
