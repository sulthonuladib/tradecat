/** Coin-info provider: gate. Split out so a per-exchange bundle imports only its own. */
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

// --- gate ----------------------------------------------------------------

/**
 * Normalise gate's public deposit/withdraw fee table — the data behind
 * gate.com/fee — optionally merged with the public `wallet/currency_chains`
 * list (used only for chains the fee table omits, and as a status-only fallback
 * when the fee table is unavailable).
 *
 * The payload is `{ data: { list: [{ coin, chains: [{ chain, withdraw_txfee,
 * withdraw_fee_percent, is_deposit_disabled, is_withdraw_disabled,
 * withdraw_amount_mini }] }] } }`. `keyword` is a search, so the coin is
 * matched exactly instead of by position.
 */
export function gateInfoFrom(feeBody: any, coin: string, chainsRaw?: unknown): CoinInfo {
  const chains: ChainInfo[] = [];
  const seen = new Set<string>();

  const symbol = coin.toUpperCase();
  const entry = listOf(feeBody?.data?.list ?? feeBody?.list).find(
    (row) => String(row?.coin ?? '').toUpperCase() === symbol,
  );

  for (const raw of listOf(entry?.chains)) {
    const name = chainNameOf(raw);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    chains.push({
      name,
      deposit: !asBool(raw?.is_deposit_disabled, false),
      withdraw: !asBool(raw?.is_withdraw_disabled, false),
      depositDelayed: false,
      withdrawDelayed: false,
      fee: num(raw?.withdraw_txfee ?? raw?.withdraw_fee),
      feePercent: num(raw?.withdraw_fee_percent ?? raw?.withdraw_percent),
      minWithdraw: num(raw?.withdraw_amount_mini ?? raw?.withdraw_min),
      maxWithdraw: num(raw?.withdraw_amount_maxi ?? raw?.withdraw_max),
    });
  }

  // Chains that only the public chain list knows about still show their status.
  for (const raw of listOf(chainsRaw)) {
    const name = chainNameOf(raw);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const disabled = asBool(raw?.is_disabled, false);
    chains.push({
      name,
      deposit: !disabled && !asBool(raw?.is_deposit_disabled, false),
      withdraw: !disabled && !asBool(raw?.is_withdraw_disabled, false),
      depositDelayed: asBool(raw?.deposit_delayed, false),
      withdrawDelayed: asBool(raw?.withdraw_delayed, false),
      fee: null,
      feePercent: null,
      minWithdraw: num(raw?.withdraw_amount_min ?? raw?.withdraw_min),
      maxWithdraw: num(raw?.withdraw_amount_max ?? raw?.withdraw_max),
    });
  }

  return {
    coin,
    deposit: coinsDeposit(chains),
    withdraw: coinsWithdraw(chains),
    chains,
    priceUsdt: null,
    source: 'gate:getCoinsDepositWithdrawFee',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}


// --- fetching ------------------------------------------------------------

const gateChainsUrl = (coin: string): string =>
  `https://api.gateio.ws/api/v4/wallet/currency_chains?currency=${encodeURIComponent(coin)}`;

/** Public fee table behind gate.com/fee; never needs a session. */
const gateFeeUrl = (coin: string): string =>
  `/api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=${encodeURIComponent(coin)}&page_size=50`;

const gateTickerUrl = (coin: string): string =>
  `https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${encodeURIComponent(coin)}_USDT`;

/** Same-origin GET for gate's public deposit/withdraw fee table. */
async function gateFeeBody(coin: string): Promise<any> {
  if (typeof fetch !== 'function') throw new Error('fetch unavailable');
  const response = await fetch(gateFeeUrl(coin), {
    credentials: 'same-origin',
    headers: { accept: 'application/json' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

async function gatePriceUsdt(coin: string): Promise<number | null> {
  try {
    const rows = await requestJson<any[]>(gateTickerUrl(coin), 8000);
    const pair = `${coin.toUpperCase()}_USDT`;
    const row = Array.isArray(rows) ? rows.find((item) => String(item?.currency_pair).toUpperCase() === pair) : null;
    return num(row?.last);
  } catch {
    return null;
  }
}

export async function getGateCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('gate', coin);
    if (cached) return cached;
  }

  let feeBody: any = null;
  let chainsRaw: unknown = [];
  let answered = false;

  try {
    feeBody = await gateFeeBody(coin);
    answered = true;
  } catch (error) {
    log('gate deposit/withdraw fee table failed', error);
  }

  const info = gateInfoFrom(feeBody, coin);
  if (!info.chains.length) {
    // The fee table did not list the coin: keep the public chain list so the
    // panel can still show deposit/withdraw status (without fees).
    try {
      chainsRaw = await requestJson(gateChainsUrl(coin));
      answered = true;
      Object.assign(info, gateInfoFrom(feeBody, coin, chainsRaw));
    } catch (error) {
      log('gate currency_chains failed', error);
    }
  }

  if (!info.chains.length) {
    if (!answered) return unavailable(coin, 'Gate API unreachable');
    info.error = 'Coin is not listed on Gate';
  }

  if (info.priceUsdt == null) info.priceUsdt = await gatePriceUsdt(coin);
  writeCache('gate', coin, info);
  return info;
}
