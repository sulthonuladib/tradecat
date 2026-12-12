/** Coin-info provider: kucoin. Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import {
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

// --- kucoin --------------------------------------------------------------

/**
 * Normalise KuCoin's public `api/v3/currencies/{coin}` payload:
 * `{ code, data: { currency, chains: [{ chainName, isDepositEnabled,
 * isWithdrawEnabled, withdrawMinFee, withdrawalMinSize, ... }] } }`.
 */
export function kucoinInfoFrom(body: any, coin: string): CoinInfo {
  const code = String(body?.code ?? '');
  if (code !== '200000' && code !== '0' && body?.data == null) {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'kucoin:currencies (unavailable)',
      updatedAt: Date.now(),
      needsLogin: false,
      error: String(body?.msg ?? body?.message ?? 'unexpected response'),
    };
  }

  const data = body?.data ?? body;
  const chains: ChainInfo[] = [];
  for (const raw of listOf(data?.chains ?? data?.networkList)) {
    const name = String(raw?.chainName ?? raw?.chain ?? raw?.network ?? '').trim().toUpperCase();
    if (!name) continue;
    chains.push({
      name,
      deposit: asBool(raw?.isDepositEnabled ?? raw?.depositEnabled, true),
      withdraw: asBool(raw?.isWithdrawEnabled ?? raw?.withdrawEnabled, true),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.withdrawMinFee ?? raw?.withdrawalMinFee ?? raw?.withdrawFee),
      feePercent: null,
      minWithdraw: num(raw?.withdrawMinSize ?? raw?.withdrawalMinSize),
      maxWithdraw: num(raw?.withdrawMaxSize ?? raw?.withdrawalMaxSize),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains, asBool(data?.isDepositEnabled, true)),
    withdraw: coinsWithdraw(chains, asBool(data?.isWithdrawEnabled, true)),
    chains,
    priceUsdt: null,
    source: 'kucoin:currencies',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const kucoinCurrencyUrl = (coin: string): string =>
  `https://api.kucoin.com/api/v3/currencies/${encodeURIComponent(coin)}`;

const kucoinTickerUrl = (coin: string): string =>
  `https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=${encodeURIComponent(coin)}-USDT`;

async function kucoinPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(kucoinTickerUrl(coin), 8000);
    return num(raw?.data?.price);
  } catch {
    return null;
  }
}

export async function getKucoinCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('kucoin', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await requestJson(kucoinCurrencyUrl(coin));
  } catch (error) {
    log('kucoin currencies failed', error);
    return unavailable(coin, 'KuCoin asset API unreachable');
  }

  const info = kucoinInfoFrom(body, coin);
  if (info.priceUsdt == null && !info.error) info.priceUsdt = await kucoinPriceUsdt(coin);
  writeCache('kucoin', coin, info);
  return info;
}
