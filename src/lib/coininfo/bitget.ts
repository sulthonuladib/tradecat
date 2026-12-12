/** Coin-info provider: bitget. Split out so a per-exchange bundle imports only its own. */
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

// --- bitget --------------------------------------------------------------

/**
 * Normalise Bitget's public `spot/public/coins` payload:
 * `{ code: "00000", data: [{ coin, chains: [{ chain, withdrawable,
 * rechargeable, withdrawFee, minWithdrawAmount, ... }] }] }`.
 *
 * The endpoint returns every coin when `coin` is omitted, but the page asks for
 * one symbol so the response stays small. String booleans are common here.
 */
export function bitgetInfoFrom(body: any, coin: string): CoinInfo {
  const code = String(body?.code ?? '');
  if (code && code !== '00000' && code !== '0') {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'bitget:spot/public/coins (unavailable)',
      updatedAt: Date.now(),
      needsLogin: false,
      error: String(body?.msg ?? body?.message ?? 'unexpected response'),
    };
  }

  const symbol = coin.toUpperCase();
  const rows = listOf(body?.data);
  const entry = rows.find((row) => String(row?.coin ?? row?.currency ?? '').toUpperCase() === symbol) ?? rows[0];

  const chains: ChainInfo[] = [];
  for (const raw of listOf(entry?.chains ?? entry?.networkList)) {
    const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? '').trim().toUpperCase();
    if (!name) continue;
    chains.push({
      name,
      deposit: asBool(raw?.rechargeable ?? raw?.depositEnable, true),
      withdraw: asBool(raw?.withdrawable ?? raw?.withdrawEnable, true),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.withdrawFee ?? raw?.withdraw_fee),
      feePercent: null,
      minWithdraw: num(raw?.minWithdrawAmount ?? raw?.minWithdraw ?? raw?.withdrawMin),
      maxWithdraw: num(raw?.maxWithdrawAmount ?? raw?.maxWithdraw ?? raw?.withdrawMax),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains, asBool(entry?.depositAllEnable, true)),
    withdraw: coinsWithdraw(chains, asBool(entry?.withdrawAllEnable, true)),
    chains,
    priceUsdt: null,
    source: 'bitget:spot/public/coins',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const bitgetCoinUrl = (coin: string): string =>
  `https://api.bitget.com/api/v2/spot/public/coins?coin=${encodeURIComponent(coin)}`;

const bitgetTickerUrl = (coin: string): string =>
  `https://api.bitget.com/api/v2/spot/market/tickers?symbol=${encodeURIComponent(coin)}USDT`;

async function bitgetPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(bitgetTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.lastPr);
  } catch {
    return null;
  }
}

export async function getBitgetCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('bitget', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await requestJson(bitgetCoinUrl(coin));
  } catch (error) {
    log('bitget spot/public/coins failed', error);
    return unavailable(coin, 'Bitget asset API unreachable');
  }

  const info = bitgetInfoFrom(body, coin);
  if (!info.chains.length && !info.error) info.error = 'Coin is not listed on Bitget';
  if (info.priceUsdt == null) info.priceUsdt = await bitgetPriceUsdt(coin);
  writeCache('bitget', coin, info);
  return info;
}
