/** Coin-info provider: reku. Split out so a per-exchange bundle imports only its own. */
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

// --- reku ----------------------------------------------------------------

const byCode = (rows: unknown, key: string, coin: string): any =>
  listOf(rows).find((row) => String(row?.[key] ?? '').trim().toUpperCase() === coin);

/**
 * Normalise Reku's public payloads (all on api.reku.id):
 *
 *   GET /v2/pages/fee   (what reku.id/fees/crypto renders)
 *     -> { coins_fee: { values: [{ account_code, send_minimum, send_maximum,
 *          chains: [{ chain_name, external_fee }] }] } }
 *   GET /v2/coins
 *     -> { result: [{ accountcode, enablecreatewallet, enablesendfund }] }
 *   GET /v3/market?mode=trade&enable=1&delisted=1
 *     -> [{ cd, c }]   (c: last price in rupiah)
 *
 * The deposit/withdraw switches are per coin, so every network of a coin shows
 * the same status. Per-network switches only exist behind the login
 * (/v2/wallet/<id>). The send limits are per coin too.
 */
export function rekuInfoFrom(feeBody: any, coinsBody: any, marketBody: any, coin: string): CoinInfo {
  const symbol = coin.toUpperCase();
  const fees = byCode(feeBody?.coins_fee?.values, 'account_code', symbol);
  const flags = byCode(coinsBody?.result, 'accountcode', symbol);
  const deposit = asBool(flags?.enablecreatewallet, false);
  const withdraw = asBool(flags?.enablesendfund, false);

  const chains: ChainInfo[] = listOf(fees?.chains).map((chain) => ({
    // Reku writes "Tron/ TRC20" next to "Ethereum/ERC20".
    name: String(chain?.chain_name ?? '').trim().replace(/\s*\/\s*/g, '/'),
    deposit,
    withdraw,
    depositDelayed: false,
    withdrawDelayed: false,
    fee: num(chain?.external_fee),
    feePercent: null,
    minWithdraw: num(fees?.send_minimum),
    maxWithdraw: num(fees?.send_maximum),
  }));

  return {
    coin,
    deposit: coinsDeposit(chains, deposit),
    withdraw: coinsWithdraw(chains, withdraw),
    chains,
    priceUsdt: null,
    priceIdr: num(byCode(marketBody, 'cd', symbol)?.c) || null,
    source: 'reku:pages/fee',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}

// --- fetching ------------------------------------------------------------

const API = 'https://api.reku.id';

/** Every payload covers all coins, so keep one copy for ten minutes. */
const payloads = new Map<string, { at: number; body: any }>();

async function allCoins(path: string, force: boolean, valid: (body: any) => boolean): Promise<any> {
  const cached = payloads.get(path);
  if (!force && cached && Date.now() - cached.at < CACHE_TTL) return cached.body;
  try {
    const body = await requestJson<any>(`${API}${path}`, 20000);
    if (!valid(body)) throw new Error('unexpected payload');
    payloads.set(path, { at: Date.now(), body });
    return body;
  } catch (error) {
    log(`reku ${path} failed`, error);
    return null;
  }
}

export async function getRekuCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('reku', coin);
    if (cached) return cached;
  }

  const [fees, coins, market] = await Promise.all([
    allCoins('/v2/pages/fee', force, (body) => Array.isArray(body?.coins_fee?.values)),
    allCoins('/v2/coins', force, (body) => Array.isArray(body?.result)),
    allCoins('/v3/market?mode=trade&enable=1&delisted=1', force, Array.isArray),
  ]);

  // Without the flags every network would read "disabled", so both are required.
  // The price only decorates the fee.
  if (!fees || !coins) return unavailable(coin, 'Reku asset API unreachable');

  const info = rekuInfoFrom(fees, coins, market, coin);
  if (!info.chains.length) info.error = 'Coin is not listed on Reku';
  writeCache('reku', coin, info);
  return info;
}
