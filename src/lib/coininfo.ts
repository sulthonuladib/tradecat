/**
 * Deposit / withdraw availability, network list, fees and limits per coin.
 *
 * The useful data lives on the web endpoints the exchange pages themselves use,
 * not on the public trading API:
 *
 *   gate.com   GET  /api/web/v1/withdraw/depositwithdraw/
 *                   getCoinsDepositWithdrawFee?keyword=COIN&page_size=50
 *              (public: data.list[].chains[] with withdraw_txfee,
 *              withdraw_fee_percent, deposit/withdraw flags and limits)
 *              GET  /wallet/currency_chains?currency=COIN   (public fallback:
 *              chain list, flags, min withdraw)
 *   mexc.fm    GET  /api/platform/asset/api/asset/spot/currency/v3?currency=COIN
 *              (session: data.chains[].chainName/enableDeposit/enableWithdraw/
 *              withdrawFee/withdrawMin + data.currencyPrice)
 *
 * Gate used to hide per-chain fees behind the session gateway
 * `POST /json_svr/query?u=116` (`type=getWithdrawChainsInfo`). That handler is
 * retired: it still answers 200 with `Content-Type: application/json`, but the
 * body is the plain text `getWithdrawChainsInfo, , `, so `response.json()`
 * throws and every fee silently disappears. The public fee table below replaced
 * it. Exchanges that still gate fees behind a login set `needsLogin`, and the
 * panel degrades to status-only.
 *
 * Fee display: fee is in coin units; `priceUsdt` (from the response or the
 * public ticker) times the USDT/IDR rate turns it into rupiah.
 */
import { getStored, setStored, requestJson, log } from './store';
import type { SiteId } from './site';

export interface ChainInfo {
  name: string;
  deposit: boolean;
  withdraw: boolean;
  depositDelayed: boolean;
  withdrawDelayed: boolean;
  /** Fixed withdrawal fee, in coin units. */
  fee: number | null;
  /** Percentage part of the fee, if the exchange charges one. */
  feePercent: number | null;
  minWithdraw: number | null;
  maxWithdraw: number | null;
}

export interface CoinInfo {
  coin: string;
  deposit: boolean;
  withdraw: boolean;
  chains: ChainInfo[];
  /** Price of one coin in USDT, used to value the withdrawal fee. */
  priceUsdt: number | null;
  source: string;
  updatedAt: number;
  /** True when the exchange answered "log in" for the fee/status endpoint. */
  needsLogin: boolean;
  error?: string;
}

const CACHE_TTL = 10 * 60 * 1000;
const CACHE_PREFIX = 'coininfo.v3';

const cacheKey = (site: SiteId, coin: string): string => `${CACHE_PREFIX}.${site}.${coin}`;

const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

function asBool(value: unknown, fallback = true): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') return !/^(false|0|off|disabled?|no)$/i.test(value.trim());
  return fallback;
}

/** Some payloads send an array, some a map keyed by name/id. */
function listOf(value: unknown): any[] {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return Object.values(value as Record<string, any>);
  return [];
}

function chainNameOf(chain: any): string {
  return String(chain?.chainName ?? chain?.chain ?? chain?.network ?? chain?.name ?? '').trim().toUpperCase();
}

function coinsDeposit(chains: ChainInfo[], fallback = true): boolean {
  return chains.length ? chains.some((chain) => chain.deposit) : fallback;
}

function coinsWithdraw(chains: ChainInfo[], fallback = true): boolean {
  return chains.length ? chains.some((chain) => chain.withdraw) : fallback;
}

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

const gateChainsUrl = (coin: string): string =>
  `https://api.gateio.ws/api/v4/wallet/currency_chains?currency=${encodeURIComponent(coin)}`;

/** Public fee table behind gate.com/fee; never needs a session. */
const gateFeeUrl = (coin: string): string =>
  `/api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=${encodeURIComponent(coin)}&page_size=50`;

const gateTickerUrl = (coin: string): string =>
  `https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${encodeURIComponent(coin)}_USDT`;

const mexcCurrencyUrl = (coin: string): string =>
  `/api/platform/asset/api/asset/spot/currency/v3?currency=${encodeURIComponent(coin)}`;

const mexcTickerUrl = (coin: string): string =>
  `https://api.mexc.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;

const binanceAllCoinsUrl = 'https://www.binance.com/bapi/capital/v1/public/capital/getNetworkCoinAll';

const binanceTickerUrl = (coin: string): string =>
  `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;

const kucoinCurrencyUrl = (coin: string): string =>
  `https://api.kucoin.com/api/v3/currencies/${encodeURIComponent(coin)}`;

const kucoinTickerUrl = (coin: string): string =>
  `https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=${encodeURIComponent(coin)}-USDT`;

const bybitCoinUrl = (coin: string): string =>
  `https://api2.bybit.com/v3/private/cht/asset-common/coin-config?coin=${encodeURIComponent(coin)}`;

const bybitTickerUrl = (coin: string): string =>
  `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(coin)}USDT`;

const okxCurrencyUrl = (coin: string): string =>
  `https://www.okx.com/api/v5/asset/currencies?ccy=${encodeURIComponent(coin)}`;

const okxTickerUrl = (coin: string): string =>
  `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(coin)}-USDT`;

const bitgetCoinUrl = (coin: string): string =>
  `https://api.bitget.com/api/v2/spot/public/coins?coin=${encodeURIComponent(coin)}`;

const bitgetTickerUrl = (coin: string): string =>
  `https://api.bitget.com/api/v2/spot/market/tickers?symbol=${encodeURIComponent(coin)}USDT`;

const lbankWithdrawUrl = (coin: string): string =>
  `https://api.lbkex.com/v2/withdrawConfigs.do?assetCode=${encodeURIComponent(coin.toLowerCase())}`;

const lbankDepositUrl = (coin: string): string =>
  `https://www.lbank.com/lbk-api/coin-wallet-center/wallet/deposit/chains?assetCode=${encodeURIComponent(coin.toUpperCase())}`;

const lbankTickerUrl = (coin: string): string =>
  `https://api.lbkex.com/v2/ticker.do?symbol=${encodeURIComponent(`${coin.toLowerCase()}_usdt`)}`;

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

async function mexcPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(mexcTickerUrl(coin), 8000);
    return num(raw?.price);
  } catch {
    return null;
  }
}

async function binancePriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(binanceTickerUrl(coin), 8000);
    return num(raw?.price);
  } catch {
    return null;
  }
}

async function kucoinPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(kucoinTickerUrl(coin), 8000);
    return num(raw?.data?.price);
  } catch {
    return null;
  }
}

async function bybitPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(bybitTickerUrl(coin), 8000);
    return num(raw?.result?.list?.[0]?.lastPrice);
  } catch {
    return null;
  }
}

async function okxPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(okxTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.last);
  } catch {
    return null;
  }
}

async function bitgetPriceUsdt(coin: string): Promise<number | null> {
  try {
    const raw = await requestJson<any>(bitgetTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.lastPr);
  } catch {
    return null;
  }
}

async function lbankPriceUsdt(coin: string): Promise<number | null> {
  if (coin.toUpperCase() === 'USDT') return 1;
  try {
    const raw = await requestJson<any>(lbankTickerUrl(coin), 8000);
    return num(raw?.data?.[0]?.ticker?.latest);
  } catch {
    return null;
  }
}

function readCache(site: SiteId, coin: string): CoinInfo | null {
  const cached = getStored<CoinInfo | null>(cacheKey(site, coin), null);
  if (!cached || !cached.updatedAt) return null;
  if (Date.now() - cached.updatedAt > CACHE_TTL) return null;
  return cached;
}

function unavailable(coin: string, message: string): CoinInfo {
  return {
    coin,
    deposit: true,
    withdraw: true,
    chains: [],
    priceUsdt: null,
    source: 'unavailable',
    updatedAt: Date.now(),
    needsLogin: false,
    error: message,
  };
}

/** The all-coins payload is ~1 MB, so keep one copy for ten minutes. */
let binanceCoinsCache: { at: number; body: any } | null = null;

async function binanceCoinsPayload(): Promise<any> {
  if (binanceCoinsCache && Date.now() - binanceCoinsCache.at < CACHE_TTL) return binanceCoinsCache.body;
  const body = await requestJson(binanceAllCoinsUrl, 20000);
  binanceCoinsCache = { at: Date.now(), body };
  return body;
}

export async function getCoinInfo(site: SiteId, coin: string, force = false): Promise<CoinInfo> {
  if (!force) {
    const cached = readCache(site, coin);
    if (cached) return cached;
  }

  if (site === 'gate') {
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
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'mexc') {
    let body: any;
    try {
      body = await mexcCurrencyBody(coin);
    } catch (error) {
      log('mexc currency/v3 failed', error);
      return unavailable(coin, 'MEXC asset API unreachable');
    }

    const info = mexcInfoFrom(body, coin);
    if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await mexcPriceUsdt(coin);
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'binance') {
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
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'kucoin') {
    let body: any;
    try {
      body = await requestJson(kucoinCurrencyUrl(coin));
    } catch (error) {
      log('kucoin currencies failed', error);
      return unavailable(coin, 'KuCoin asset API unreachable');
    }

    const info = kucoinInfoFrom(body, coin);
    if (info.priceUsdt == null && !info.error) info.priceUsdt = await kucoinPriceUsdt(coin);
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'bybit') {
    let body: any;
    try {
      body = await bybitCoinBody(coin);
    } catch (error) {
      log('bybit coin-config failed', error);
      return unavailable(coin, 'Bybit asset API unreachable');
    }

    const info = bybitInfoFrom(body, coin);
    if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await bybitPriceUsdt(coin);
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'okx') {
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
      setStored(cacheKey(site, coin), info);
      return info;
    }

    const info = okxInfoFrom(body, coin);
    if (!info.chains.length && !info.error && !info.needsLogin) info.error = 'Coin is not listed on OKX';
    if (info.priceUsdt == null && !info.needsLogin) info.priceUsdt = await okxPriceUsdt(coin);
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'bitget') {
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
    setStored(cacheKey(site, coin), info);
    return info;
  }

  if (site === 'lbank') {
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
    setStored(cacheKey(site, coin), info);
    return info;
  }

  return unavailable(coin, 'Unsupported site');
}
