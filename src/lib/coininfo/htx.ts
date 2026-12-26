/** Coin-info provider: htx (Huobi). Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import {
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

// --- htx -----------------------------------------------------------------

/** HTX sends 999999999999999999 when a network has no withdrawal maximum. */
const NO_LIMIT = 1e17;

/**
 * Normalise HTX's public `v2/reference/currencies` payload:
 * `{ code: 200, data: [{ currency, chains: [{ displayName, depositStatus,
 * withdrawStatus, withdrawFeeType, transactFeeWithdraw, minWithdrawAmt,
 * maxWithdrawAmt, ... }] }] }`.
 *
 * `chain` is an internal id (`trc20usdt`, `trx1`); `displayName` is the name in
 * HTX's own network picker. Statuses are `allowed` / `prohibited`.
 */
export function htxInfoFrom(body: any, coin: string): CoinInfo {
  if (Number(body?.code) !== 200) {
    return {
      ...unavailable(coin, String(body?.message ?? body?.['err-msg'] ?? 'unexpected response')),
      source: 'htx:reference/currencies (unavailable)',
    };
  }

  const symbol = coin.toLowerCase();
  const entry = listOf(body?.data).find((row) => String(row?.currency ?? '').toLowerCase() === symbol);

  const chains: ChainInfo[] = [];
  for (const raw of listOf(entry?.chains)) {
    const name = String(raw?.displayName || raw?.chain || '').trim().toUpperCase();
    if (!name) continue;
    // "ratio" networks charge a percentage with a floor (minTransactFeeWithdraw).
    // The floor is not added on top, so it must not be shown as a fixed fee.
    const rate = num(raw?.transactFeeRateWithdraw);
    const max = num(raw?.maxWithdrawAmt);
    chains.push({
      name,
      deposit: raw?.depositStatus === 'allowed',
      withdraw: raw?.withdrawStatus === 'allowed',
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.transactFeeWithdraw),
      feePercent: rate == null ? null : Number((rate * 100).toFixed(6)),
      minWithdraw: num(raw?.minWithdrawAmt),
      maxWithdraw: max != null && max < NO_LIMIT ? max : null,
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains),
    withdraw: coinsWithdraw(chains),
    chains,
    priceUsdt: null,
    source: 'htx:reference/currencies',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}

// --- fetching ------------------------------------------------------------

const htxCurrencyUrl = (coin: string): string =>
  `https://api.huobi.pro/v2/reference/currencies?currency=${encodeURIComponent(coin.toLowerCase())}`;

const htxTickerUrl = (coin: string): string =>
  `https://api.huobi.pro/market/detail/merged?symbol=${encodeURIComponent(coin.toLowerCase())}usdt`;

async function htxPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(htxTickerUrl(coin), 8000);
    return num(raw?.tick?.close);
  } catch {
    return null;
  }
}

export async function getHtxCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('htx', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await requestJson(htxCurrencyUrl(coin));
  } catch (error) {
    log('htx reference/currencies failed', error);
    return unavailable(coin, 'HTX asset API unreachable');
  }

  const info = htxInfoFrom(body, coin);
  if (!info.chains.length && !info.error) info.error = 'Coin is not listed on HTX';
  if (!info.error) info.priceUsdt = await htxPriceUsdt(coin);
  writeCache('htx', coin, info);
  return info;
}
