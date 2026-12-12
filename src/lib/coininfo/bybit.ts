/** Coin-info provider: bybit. Split out so a per-exchange bundle imports only its own. */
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

// --- bybit ---------------------------------------------------------------

/**
 * Normalise Bybit's web `asset-common/coin-config` payload. It follows the v5
 * coin-info shape (`result.rows[].chains[]` with `chain`, `chainDeposit`,
 * `chainWithdraw`, `withdrawFee`, `withdrawMin`, `withdrawMax`), but the web
 * endpoint wraps it in `ret_code` instead of `retCode`.
 *
 * The endpoint is session backed ("private" in Bybit's URL), so a logged-out
 * response is reported as `needsLogin` and the panel degrades to a hint.
 */
export function bybitInfoFrom(body: any, coin: string): CoinInfo {
  const retCode = Number(body?.ret_code ?? body?.retCode ?? 0);
  const message = String(body?.ret_msg ?? body?.retMsg ?? body?.message ?? '');
  if (retCode !== 0 || /auth|login/i.test(message)) {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'bybit:coin-config (login required)',
      updatedAt: Date.now(),
      needsLogin: true,
    };
  }

  const result = body?.result ?? body?.data ?? body;
  const rows = listOf(result?.rows ?? result?.list ?? result);
  const symbol = coin.toUpperCase();
  const entry = rows.find((row) => String(row?.coin ?? row?.currency ?? '').toUpperCase() === symbol) ?? rows[0];

  const chains: ChainInfo[] = [];
  for (const raw of listOf(entry?.chains ?? entry?.networkList)) {
    const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? '').trim().toUpperCase();
    if (!name) continue;
    chains.push({
      name,
      deposit: asBool(raw?.chainDeposit ?? raw?.depositEnable, true),
      withdraw: asBool(raw?.chainWithdraw ?? raw?.withdrawEnable, true),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.withdrawFee ?? raw?.withdraw_fee),
      feePercent: null,
      minWithdraw: num(raw?.withdrawMin ?? raw?.withdraw_min),
      maxWithdraw: num(raw?.withdrawMax ?? raw?.withdraw_max),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains),
    withdraw: coinsWithdraw(chains),
    chains,
    priceUsdt: null,
    source: 'bybit:coin-config',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const bybitCoinUrl = (coin: string): string =>
  `https://api2.bybit.com/v3/private/cht/asset-common/coin-config?coin=${encodeURIComponent(coin)}`;

const bybitTickerUrl = (coin: string): string =>
  `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(coin)}USDT`;

/**
 * Bybit's coin-config lives on api2, but the page session belongs to
 * bybit.com. Try the page's own fetch first (it sends credentials and passes
 * the edge checks), then fall back to the extension request.
 */
async function bybitCoinBody(coin: string): Promise<any> {
  if (typeof fetch === 'function' && /(^|\.)bybit\.com$/.test(location.hostname)) {
    try {
      const response = await fetch(bybitCoinUrl(coin), {
        credentials: 'include',
        headers: { accept: 'application/json' },
      });
      if (response.ok) return response.json();
    } catch {
      /* fall through to the GM request */
    }
  }
  return requestJson(bybitCoinUrl(coin));
}

async function bybitPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(bybitTickerUrl(coin), 8000);
    return num(raw?.result?.list?.[0]?.lastPrice);
  } catch {
    return null;
  }
}

export async function getBybitCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('bybit', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await bybitCoinBody(coin);
  } catch (error) {
    log('bybit coin-config failed', error);
    return unavailable(coin, 'Bybit asset API unreachable');
  }

  const info = bybitInfoFrom(body, coin);
  if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await bybitPriceUsdt(coin);
  writeCache('bybit', coin, info);
  return info;
}
