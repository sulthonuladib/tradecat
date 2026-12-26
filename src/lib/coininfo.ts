/** Full coin-info registry. Per-exchange runtimes import their provider directly. */
import { unavailable, type CoinInfo } from './coininfo/common';
import { getBinanceCoinInfo } from './coininfo/binance';
import { getBitgetCoinInfo } from './coininfo/bitget';
import { getBybitCoinInfo } from './coininfo/bybit';
import { getGateCoinInfo } from './coininfo/gate';
import { getHtxCoinInfo } from './coininfo/htx';
import { getKucoinCoinInfo } from './coininfo/kucoin';
import { getLbankCoinInfo } from './coininfo/lbank';
import { getMexcCoinInfo } from './coininfo/mexc';
import { getMobeeCoinInfo } from './coininfo/mobee';
import { getOkxCoinInfo } from './coininfo/okx';
import { getRekuCoinInfo } from './coininfo/reku';
import { getTokocryptoCoinInfo } from './coininfo/tokocrypto';
import type { SiteId } from './site';

export * from './coininfo/common';
export { gateInfoFrom, getGateCoinInfo } from './coininfo/gate';
export { mexcInfoFrom, getMexcCoinInfo } from './coininfo/mexc';
export { binanceInfoFrom, getBinanceCoinInfo } from './coininfo/binance';
export { kucoinInfoFrom, getKucoinCoinInfo } from './coininfo/kucoin';
export { bybitInfoFrom, getBybitCoinInfo } from './coininfo/bybit';
export { okxInfoFrom, getOkxCoinInfo } from './coininfo/okx';
export { bitgetInfoFrom, getBitgetCoinInfo } from './coininfo/bitget';
export { lbankInfoFrom, getLbankCoinInfo } from './coininfo/lbank';
export { htxInfoFrom, getHtxCoinInfo } from './coininfo/htx';
export { mobeeInfoFrom, getMobeeCoinInfo } from './coininfo/mobee';
export { rekuInfoFrom, getRekuCoinInfo } from './coininfo/reku';
export { tokocryptoInfoFrom, getTokocryptoCoinInfo } from './coininfo/tokocrypto';

export async function getCoinInfo(site: SiteId, coin: string, force = false): Promise<CoinInfo> {
  if (site === 'gate') return getGateCoinInfo(coin, force);
  if (site === 'mexc') return getMexcCoinInfo(coin, force);
  if (site === 'binance') return getBinanceCoinInfo(coin, force);
  if (site === 'kucoin') return getKucoinCoinInfo(coin, force);
  if (site === 'bybit') return getBybitCoinInfo(coin, force);
  if (site === 'okx') return getOkxCoinInfo(coin, force);
  if (site === 'bitget') return getBitgetCoinInfo(coin, force);
  if (site === 'lbank') return getLbankCoinInfo(coin, force);
  if (site === 'htx') return getHtxCoinInfo(coin, force);
  if (site === 'mobee') return getMobeeCoinInfo(coin, force);
  if (site === 'tokocrypto') return getTokocryptoCoinInfo(coin, force);
  if (site === 'reku') return getRekuCoinInfo(coin, force);
  return unavailable(coin, 'Unsupported site');
}
