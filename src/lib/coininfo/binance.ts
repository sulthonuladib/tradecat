/** Coin-info provider: binance. Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import {
  CACHE_TTL,
  asBool,
  coinsDeposit,
  coinsWithdraw,
  listOf,
  num,
  readCache,
  unavailable,
  writeCache,
  type ChainInfo,
  type CoinInfo,
} from './common';

// --- binance -------------------------------------------------------------

/**
 * Normalise Binance's public `getNetworkCoinAll` payload:
 * `{ data: [{ coin, networkList: [{ network, depositEnable, withdrawEnable,
 * withdrawFee, withdrawMin, withdrawMax }] }] }`.
 *
 * The endpoint returns every coin at once, so the caller caches the payload
 * for the session and this function only picks the requested coin.
 */
export function binanceInfoFrom(body: unknown, coin: string): CoinInfo {
  const rows = listOf((body as any)?.data ?? body);
  const symbol = coin.toUpperCase();
  const entry = rows.find((row) => String(row?.coin ?? '').toUpperCase() === symbol);
  if (!entry) {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'binance:getNetworkCoinAll (coin not listed)',
      updatedAt: Date.now(),
      needsLogin: false,
    };
  }

  const chains: ChainInfo[] = [];
  for (const raw of listOf(entry?.networkList ?? entry?.networks)) {
    const name = String(raw?.network ?? raw?.networkDisplay ?? raw?.chain ?? '').trim().toUpperCase();
    if (!name) continue;
    chains.push({
      name,
      deposit: asBool(raw?.depositEnable ?? raw?.deposit_enable, true),
      withdraw: asBool(raw?.withdrawEnable ?? raw?.withdraw_enable, true),
      depositDelayed: asBool(raw?.depositDelayed ?? raw?.deposit_delayed, false),
      withdrawDelayed: asBool(raw?.withdrawDelayed ?? raw?.withdraw_delayed, false),
      fee: num(raw?.withdrawFee ?? raw?.withdraw_fee),
      feePercent: null,
      minWithdraw: num(raw?.withdrawMin ?? raw?.withdraw_min),
      maxWithdraw: num(raw?.withdrawMax ?? raw?.withdraw_max),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains, asBool(entry?.depositAllEnable, true)),
    withdraw: coinsWithdraw(chains, asBool(entry?.withdrawAllEnable, true)),
    chains,
    priceUsdt: null,
    source: 'binance:getNetworkCoinAll',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const binanceAllCoinsUrl = 'https://www.binance.com/bapi/capital/v1/public/capital/getNetworkCoinAll';

const binanceTickerUrl = (coin: string): string =>
  `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;

/** The all-coins payload is ~1 MB, so keep one copy for ten minutes. */
let binanceCoinsCache: { at: number; body: any } | null = null;

async function binanceCoinsPayload(): Promise<any> {
  if (binanceCoinsCache && Date.now() - binanceCoinsCache.at < CACHE_TTL) return binanceCoinsCache.body;
  const body = await requestJson(binanceAllCoinsUrl, 20000);
  binanceCoinsCache = { at: Date.now(), body };
  return body;
}

async function binancePriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(binanceTickerUrl(coin), 8000);
    return num(raw?.price);
  } catch {
    return null;
  }
}

export async function getBinanceCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('binance', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await binanceCoinsPayload();
  } catch (error) {
    log('binance getNetworkCoinAll failed', error);
    return unavailable(coin, 'Binance asset API unreachable');
  }

  const info = binanceInfoFrom(body, coin);
  if (info.priceUsdt == null) info.priceUsdt = await binancePriceUsdt(coin);
  if (!info.chains.length && !info.error) info.error = 'Coin is not listed on Binance';
  writeCache('binance', coin, info);
  return info;
}
