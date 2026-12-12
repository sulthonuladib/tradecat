/** Coin-info provider: lbank. Split out so a per-exchange bundle imports only its own. */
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

// --- lbank ---------------------------------------------------------------

/**
 * Normalise LBank's two public asset payloads:
 *
 *   GET api.lbkex.com/v2/withdrawConfigs.do?assetCode=btc
 *     -> { data: [{ assetCode, chain, min, fee, canWithDraw }] }
 *   GET www.lbank.com/lbk-api/coin-wallet-center/wallet/deposit/chains?assetCode=BTC
 *     -> { code: 200, data: { depositEnabled, chainList: [{ chainName,
 *          depositEnabled, minQty, depositCloseReason }] } }
 *
 * The withdraw list carries the fee and minimum, while the deposit list
 * carries the deposit flag. Chains are merged by name, with deposit order
 * kept first so the panel reads like LBank's own network picker.
 */
export function lbankInfoFrom(depositBody: any, withdrawBody: any, coin: string): CoinInfo {
  const symbol = coin.toLowerCase();
  const depositData = depositBody?.data ?? null;
  const withdrawRows = String(withdrawBody?.result) === 'true' && Array.isArray(withdrawBody?.data)
    ? withdrawBody.data.filter((row: any) => String(row?.assetCode ?? '').toLowerCase() === symbol)
    : [];

  const chains: ChainInfo[] = [];
  const byName = new Map<string, ChainInfo>();

  for (const raw of listOf(depositData?.chainList)) {
    const name = chainNameOf(raw);
    if (!name || byName.has(name)) continue;
    const reason = String(raw?.depositCloseReason ?? '').trim();
    const chain: ChainInfo = {
      name,
      deposit: asBool(raw?.depositEnabled, true) && !reason,
      withdraw: true,
      depositDelayed: false,
      withdrawDelayed: false,
      fee: null,
      feePercent: null,
      minWithdraw: null,
      maxWithdraw: null,
    };
    byName.set(name, chain);
    chains.push(chain);
  }

  for (const raw of listOf(withdrawRows)) {
    const name = chainNameOf({ chain: raw?.chain, network: raw?.chain });
    if (!name) continue;
    let chain = byName.get(name);
    if (!chain) {
      chain = {
        name,
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: null,
        feePercent: null,
        minWithdraw: null,
        maxWithdraw: null,
      };
      byName.set(name, chain);
      chains.push(chain);
    }
    chain.withdraw = asBool(raw?.canWithDraw, true);
    chain.fee = num(raw?.fee);
    chain.minWithdraw = num(raw?.min);
  }

  const deposit = chains.length ? coinsDeposit(chains) : asBool(depositData?.depositEnabled, true);
  const withdraw = chains.length ? coinsWithdraw(chains) : true;

  return {
    coin,
    deposit,
    withdraw,
    chains,
    priceUsdt: null,
    source: withdrawRows.length ? 'lbank:withdrawConfigs + deposit/chains' : 'lbank:deposit/chains',
    updatedAt: Date.now(),
    needsLogin: false,
  };
}

// --- fetching ------------------------------------------------------------

const lbankWithdrawUrl = (coin: string): string =>
  `https://api.lbkex.com/v2/withdrawConfigs.do?assetCode=${encodeURIComponent(coin.toLowerCase())}`;

const lbankDepositUrl = (coin: string): string =>
  `https://www.lbank.com/lbk-api/coin-wallet-center/wallet/deposit/chains?assetCode=${encodeURIComponent(coin.toUpperCase())}`;

const lbankTickerUrl = (coin: string): string =>
  `https://api.lbkex.com/v2/ticker.do?symbol=${encodeURIComponent(`${coin.toLowerCase()}_usdt`)}`;

async function lbankPriceUsdt(coin: string): Promise<number | null> {
  if (coin.toUpperCase() === 'USDT') return 1;
  try {
    const raw = await requestJson<any>(lbankTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.ticker?.latest);
  } catch {
    return null;
  }
}

export async function getLbankCoinInfo(coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache('lbank', coin);
    if (cached) return cached;
  }

  let depositBody: any = null;
  let withdrawBody: any = null;
  let answered = false;

  try {
    withdrawBody = await requestJson(lbankWithdrawUrl(coin));
    answered = true;
  } catch (error) {
    log('lbank withdrawConfigs failed', error);
  }

  try {
    depositBody = await requestJson(lbankDepositUrl(coin));
    answered = true;
  } catch (error) {
    log('lbank deposit/chains failed', error);
  }

  if (!answered) return unavailable(coin, 'LBank asset API unreachable');

  const info = lbankInfoFrom(depositBody, withdrawBody, coin);
  if (!info.chains.length && !info.error) info.error = 'Coin is not listed on LBank';
  if (info.priceUsdt == null) info.priceUsdt = await lbankPriceUsdt(coin);
  writeCache('lbank', coin, info);
  return info;
}
