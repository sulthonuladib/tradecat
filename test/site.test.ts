import { describe, expect, test } from 'bun:test';
import { currentPair, depositUrl, detectSite, isPanelOnlySite, isSimpleSite, usesApiBook, withdrawUrl } from '../src/lib/site';

describe('detectSite', () => {
  test('recognises every supported host, including subdomains', () => {
    expect(detectSite('www.gate.com')).toBe('gate');
    expect(detectSite('www.mexc.fm')).toBe('mexc');
    expect(detectSite('www.binance.com')).toBe('binance');
    expect(detectSite('www.kucoin.com')).toBe('kucoin');
    expect(detectSite('www.bybit.com')).toBe('bybit');
    expect(detectSite('www.okx.com')).toBe('okx');
    expect(detectSite('www.bitget.com')).toBe('bitget');
    expect(detectSite('www.lbank.com')).toBe('lbank');
    expect(detectSite('lbank.info')).toBe('lbank');
    expect(detectSite('www.htx.com')).toBe('htx');
    expect(detectSite('nothtx.com')).toBe('generic');
    expect(detectSite('indodax.com')).toBe('indodax');
    expect(detectSite('mobee.com')).toBe('mobee');
    expect(detectSite('www.tokocrypto.com')).toBe('tokocrypto');
    expect(detectSite('reku.id')).toBe('reku');
    expect(detectSite('notreku.id')).toBe('generic');
    expect(detectSite('nottokocrypto.com')).toBe('generic');
    expect(detectSite('example.com')).toBe('generic');
    // A lookalike host must not match.
    expect(detectSite('notbinance.com')).toBe('generic');
  });

  test('flags the simple and API-book sites', () => {
    expect(isSimpleSite('indodax')).toBe(true);
    expect(isSimpleSite('mobee')).toBe(false);
    expect(isSimpleSite('tokocrypto')).toBe(false);
    expect(isPanelOnlySite('tokocrypto')).toBe(true);
    expect(isPanelOnlySite('mobee')).toBe(true);
    expect(isPanelOnlySite('reku')).toBe(true);
    expect(isPanelOnlySite('indodax')).toBe(false);
    expect(isSimpleSite('kucoin')).toBe(false);
    expect(usesApiBook('bybit')).toBe(true);
    expect(usesApiBook('okx')).toBe(true);
    expect(usesApiBook('lbank')).toBe(true);
    expect(usesApiBook('bitget')).toBe(false);
    expect(usesApiBook('htx')).toBe(false);
    expect(isPanelOnlySite('htx')).toBe(false);
    expect(usesApiBook('binance')).toBe(false);
  });
});

describe('depositUrl', () => {
  test('uses KuCoin’s supported deposit route, not the missing /assets/deposit page', () => {
    const location = new URL('https://www.kucoin.com/trade/BTC-USDT');
    const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
    Object.defineProperty(globalThis, 'location', { configurable: true, value: location });
    try {
      // KuCoin’s Deposit FAQ links to /assets/coin:
      // https://www.kucoin.com/support/900002595503
      expect(depositUrl('kucoin', 'BTC')).toBe('https://www.kucoin.com/assets/coin');
      location.pathname = '/id/trade/ETH-USDT';
      expect(depositUrl('kucoin', 'ETH')).toBe('https://www.kucoin.com/assets/coin');
    } finally {
      if (original) Object.defineProperty(globalThis, 'location', original);
      else Reflect.deleteProperty(globalThis, 'location');
    }
  });
});

describe('deposit / withdraw URLs for LBank', () => {
  const location = new URL('https://www.lbank.com/trade/btc_usdt');
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: location });
  try {
    expect(depositUrl('lbank', 'BTC')).toBe('https://www.lbank.com/wallet/account/main/deposit/crypto/btc');
    expect(withdrawUrl('lbank', 'BTC')).toBe('https://www.lbank.com/wallet/account/main/withdrawal/crypto/btc');
  } finally {
    if (original) Object.defineProperty(globalThis, 'location', original);
    else Reflect.deleteProperty(globalThis, 'location');
  }
});

describe('deposit / withdraw URLs for OKX and Bitget', () => {
  const location = new URL('https://www.okx.com/trade-spot/BTC-USDT');
  const original = Object.getOwnPropertyDescriptor(globalThis, 'location');
  Object.defineProperty(globalThis, 'location', { configurable: true, value: location });
  try {
    expect(depositUrl('okx', 'BTC')).toBe('https://www.okx.com/balance/recharge');
    expect(withdrawUrl('okx', 'BTC')).toBe('https://www.okx.com/balance/withdraw');
    expect(depositUrl('bitget', 'BTC')).toBe('https://www.okx.com/asset/deposit');
    expect(withdrawUrl('bitget', 'BTC')).toBe('https://www.okx.com/asset/withdraw');
    location.hostname = 'www.bitget.com';
    expect(depositUrl('bitget', 'BTC')).toBe('https://www.bitget.com/asset/deposit');
    expect(withdrawUrl('bitget', 'BTC')).toBe('https://www.bitget.com/asset/withdraw');
  } finally {
    if (original) Object.defineProperty(globalThis, 'location', original);
    else Reflect.deleteProperty(globalThis, 'location');
  }
});

describe('currentPair', () => {
  test('reads underscore and dash pairs', () => {
    expect(currentPair('/trade/BTC_USDT')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/trade/ETH-BTC')).toEqual({ base: 'ETH', quote: 'BTC' });
    expect(currentPair('/exchange/sol_usdt')).toEqual({ base: 'SOL', quote: 'USDT' });
  });

  test('reads OKX and Bitget spot pairs', () => {
    expect(currentPair('/trade-spot/btc-usdt')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/trade-margin/ETH-USDT')).toEqual({ base: 'ETH', quote: 'USDT' });
    expect(currentPair('/spot/BTCUSDT')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/en/spot/ETHUSDT')).toEqual({ base: 'ETH', quote: 'USDT' });
  });

  test('reads Bybit two-segment pairs', () => {
    expect(currentPair('/en/trade/spot/BTC/USDT')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/trade/spot/1000PEPE/USDT')).toEqual({ base: '1000PEPE', quote: 'USDT' });
  });

  test('reads LBank underscore pairs', () => {
    expect(currentPair('/trade/btc_usdt')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/trade/1000SHIB_usdt')).toEqual({ base: '1000SHIB', quote: 'USDT' });
    // LBank also serves spot pairs as /spot/<coin>_usdt.
    expect(currentPair('/spot/predict_usdt')).toEqual({ base: 'PREDICT', quote: 'USDT' });
    expect(currentPair('/spot/btc_usdt')).toEqual({ base: 'BTC', quote: 'USDT' });
  });

  test('reads Indodax concatenated pairs', () => {
    expect(currentPair('/market/BTCIDR')).toEqual({ base: 'BTC', quote: 'IDR' });
    expect(currentPair('/market/ETHUSDT')).toEqual({ base: 'ETH', quote: 'USDT' });
    expect(currentPair('/trade/SOLIDR/index.html')).toEqual({ base: 'SOL', quote: 'IDR' });
  });

  test('reads Mobee spot-trade pairs', () => {
    expect(currentPair('/app/spot-trade/ADA-IDR')).toEqual({ base: 'ADA', quote: 'IDR' });
    expect(currentPair('/en/app/spot-trade/001RWA-USDT')).toEqual({ base: '001RWA', quote: 'USDT' });
    expect(currentPair('/app/wallet')).toBeNull();
  });

  test('reads Tokocrypto pairs behind the language prefix', () => {
    expect(currentPair('/id/trade/BTC_IDR')).toEqual({ base: 'BTC', quote: 'IDR' });
    expect(currentPair('/en/trade/ETH_USDT')).toEqual({ base: 'ETH', quote: 'USDT' });
  });

  test('reads Reku pairs, with and without the language prefix', () => {
    expect(currentPair('/trade/BTC-IDR')).toEqual({ base: 'BTC', quote: 'IDR' });
    expect(currentPair('/en/trade/S-IDR')).toEqual({ base: 'S', quote: 'IDR' });
    expect(currentPair('/wallet')).toBeNull();
  });

  test('returns null outside a trade page', () => {
    expect(currentPair('/')).toBeNull();
    expect(currentPair('/markets')).toBeNull();
  });
});
