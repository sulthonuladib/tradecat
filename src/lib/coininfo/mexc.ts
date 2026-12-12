/** Coin-info provider: mexc. Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import {
  asBool,
  chainNameOf,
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

// --- mexc ----------------------------------------------------------------

/**
 * Normalise MEXC's `currency/v3` web payload:
 * `{ data: { currencyPrice, chains: [{ chainName, enableDeposit,
 * enableWithdraw, withdrawFee, withdrawMin, ... }] } }`.
 *
 * The signed `/api/v3/capital/config/getall` endpoint the old code tried needs
 * an API key and never works from the page; this one uses the session cookies.
 */
export function mexcInfoFrom(body: any, coin: string): CoinInfo {
  const code = Number(body?.code);
  const message = String(body?.msg ?? body?.message ?? '');
  if (code === 401 || /log ?in/i.test(message)) {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'mexc:currency/v3 (login required)',
      updatedAt: Date.now(),
      needsLogin: true,
    };
  }

  const data = body?.data ?? body;
  const chains: ChainInfo[] = [];
  for (const raw of listOf(data?.chains ?? data?.networkList ?? data?.networks)) {
    const name = chainNameOf(raw);
    if (!name) continue;
    chains.push({
      name,
      deposit: asBool(raw?.enableDeposit ?? raw?.depositEnable ?? raw?.deposit_enable, true),
      withdraw: asBool(raw?.enableWithdraw ?? raw?.withdrawEnable ?? raw?.withdraw_enable, true),
      depositDelayed: asBool(raw?.depositDelayed ?? raw?.deposit_delayed, false),
      withdrawDelayed: asBool(raw?.withdrawDelayed ?? raw?.withdraw_delayed, false),
      fee: num(raw?.withdrawFee ?? raw?.withdraw_fee ?? raw?.fee),
      feePercent: num(raw?.withdrawFeePercent ?? raw?.withdrawPercent ?? raw?.withdraw_percent),
      minWithdraw: num(raw?.withdrawMin ?? raw?.withdraw_min ?? raw?.minWithdraw),
      maxWithdraw: num(raw?.withdrawMax ?? raw?.withdraw_max ?? raw?.maxWithdraw),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains, asBool(data?.enableDeposit, true)),
    withdraw: coinsWithdraw(chains, asBool(data?.enableWithdraw, true)),
    chains,
    priceUsdt: num(data?.currencyPrice ?? data?.currency_price),
    source: 'mexc:currency/v3',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const mexcCurrencyUrl = (coin: string): string =>
  `/api/platform/asset/api/asset/spot/currency/v3?currency=${encodeURIComponent(coin)}`;

const mexcTickerUrl = (coin: string): string =>
  `https://api.mexc.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;

/** Same-origin GET with the page session (MEXC's web asset API). */
async function mexcCurrencyBody(coin: string): Promise<any> {
  if (typeof fetch !== 'function') throw new Error('fetch unavailable');
  const response = await fetch(mexcCurrencyUrl(coin), {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function mexcPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(mexcTickerUrl(coin), 8000);
    return num(raw?.price);
  } catch {
    return null;
  }
}

export async function getMexcCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('mexc', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await mexcCurrencyBody(coin);
  } catch (error) {
    log('mexc currency/v3 failed', error);
    return unavailable(coin, 'MEXC asset API unreachable');
  }

  const info = mexcInfoFrom(body, coin);
  if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await mexcPriceUsdt(coin);
  writeCache('mexc', coin, info);
  return info;
}
