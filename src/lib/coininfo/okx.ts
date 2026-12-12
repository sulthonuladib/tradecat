/** Coin-info provider: okx. Split out so a per-exchange bundle imports only its own. */
import { requestJson, log } from '../store';
import {
  asBool,
  coinsDeposit,
  coinsWithdraw,
  listOf,
  num,
  readCache,
  writeCache,
  type ChainInfo,
  type CoinInfo,
} from './common';

// --- okx -----------------------------------------------------------------

/**
 * Normalise OKX's asset-currency payload:
 * `{ code: "0", data: [{ ccy, chain, canDep, canWd, minWd, maxWd, fee, ... }] }`.
 * `/api/v5/asset/currencies` is the official asset endpoint; it is key/session
 * protected, so a logged-out (or key-less) request is reported as `needsLogin`
 * and the trading/orderbook side keeps working.
 */
export function okxInfoFrom(body: any, coin: string): CoinInfo {
  const code = String(body?.code ?? '');
  const message = String(body?.msg ?? body?.message ?? '');
  if ((code && code !== '0') || !Array.isArray(body?.data)) {
    if (code === '50103' || /access-key|login|auth/i.test(message)) {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: 'okx:asset/currencies (login required)',
        updatedAt: Date.now(),
        needsLogin: true,
      };
    }
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: 'okx:asset/currencies (unavailable)',
      updatedAt: Date.now(),
      needsLogin: false,
      error: message || 'unexpected response',
    };
  }

  const symbol = coin.toUpperCase();
  const chains: ChainInfo[] = [];
  const seen = new Set<string>();
  for (const raw of listOf(body?.data)) {
    if (raw?.ccy && String(raw.ccy).toUpperCase() !== symbol) continue;
    const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? '').trim().toUpperCase();
    if (!name || seen.has(name)) continue;
    seen.add(name);
    chains.push({
      name,
      deposit: asBool(raw?.canDep ?? raw?.depositEnable, true),
      withdraw: asBool(raw?.canWd ?? raw?.withdrawEnable, true),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.fee ?? raw?.withdrawFee),
      feePercent: null,
      minWithdraw: num(raw?.minWd ?? raw?.withdrawMin),
      maxWithdraw: num(raw?.maxWd ?? raw?.withdrawMax),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains),
    withdraw: coinsWithdraw(chains),
    chains,
    priceUsdt: null,
    source: 'okx:asset/currencies',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const okxCurrencyUrl = (coin: string): string =>
  `https://www.okx.com/api/v5/asset/currencies?ccy=${encodeURIComponent(coin)}`;

const okxTickerUrl = (coin: string): string =>
  `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(coin)}-USDT`;

async function okxPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(okxTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.last);
  } catch {
    return null;
  }
}

export async function getOkxCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('okx', coin);
    if (cached) return cached;
  }

  let body: any;
  try {
    body = await requestJson(okxCurrencyUrl(coin));
  } catch (error) {
    // The asset endpoint answers 401 unless an API key/session is present.
    // Keep the panel honest instead of showing a red "unreachable" error.
    log('okx asset/currencies requires a session', error);
    const info: CoinInfo = {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: await okxPriceUsdt(coin),
      source: 'okx:asset/currencies (login required)',
      updatedAt: Date.now(),
      needsLogin: true,
    };
    writeCache('okx', coin, info);
    return info;
  }

  const info = okxInfoFrom(body, coin);
  if (!info.chains.length && !info.error && !info.needsLogin) info.error = 'Coin is not listed on OKX';
  if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await okxPriceUsdt(coin);
  writeCache('okx', coin, info);
  return info;
}
