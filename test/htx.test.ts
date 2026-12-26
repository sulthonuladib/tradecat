import { describe, expect, test } from 'bun:test';
import { htxInfoFrom } from '../src/lib/coininfo';
import { currentPair, depositUrl, withdrawUrl } from '../src/lib/site';

const NO_LIMIT = '999999999999999999.000000000000000000';

// Trimmed from api.huobi.pro/v2/reference/currencies?currency=btc
const body = {
  code: 200,
  data: [
    {
      currency: 'btc',
      chains: [
        { chain: 'btc', displayName: 'BTC', depositStatus: 'allowed', withdrawStatus: 'allowed', withdrawFeeType: 'fixed', transactFeeWithdraw: '0.00005', minWithdrawAmt: '0.001', maxWithdrawAmt: NO_LIMIT },
        { chain: 'basecbbtc', displayName: 'BASE', depositStatus: 'allowed', withdrawStatus: 'prohibited', withdrawFeeType: 'ratio', minTransactFeeWithdraw: '0.00001', transactFeeRateWithdraw: '0.001', minWithdrawAmt: '0.0000064', maxWithdrawAmt: '10.000000000000000000' },
      ],
    },
  ],
};

describe('htxInfoFrom', () => {
  test('reads status, fixed fee and limits, dropping the no-limit sentinel', () => {
    const info = htxInfoFrom(body, 'BTC');
    expect(info.error).toBeUndefined();
    expect(info.chains[0]).toMatchObject({ name: 'BTC', deposit: true, withdraw: true, fee: 0.00005, feePercent: null, minWithdraw: 0.001, maxWithdraw: null });
  });

  test('shows a ratio fee as a percentage, not its floor as a fixed fee', () => {
    const chain = htxInfoFrom(body, 'BTC').chains[1];
    expect(chain).toMatchObject({ name: 'BASE', deposit: true, withdraw: false, fee: null, feePercent: 0.1, maxWithdraw: 10 });
  });

  test('handles an unknown coin and an API error', () => {
    expect(htxInfoFrom({ code: 200, data: [] }, 'NOPE').chains).toEqual([]);
    expect(htxInfoFrom({ code: 2002, message: 'invalid field value' }, 'BTC').error).toBe('invalid field value');
  });
});

describe('htx URLs', () => {
  test('parses trade pages but not the fiat pages that share the match', () => {
    expect(currentPair('/trade/btc_usdt')).toEqual({ base: 'BTC', quote: 'USDT' });
    expect(currentPair('/en-us/trade/trx_usdt')).toEqual({ base: 'TRX', quote: 'USDT' });
    expect(currentPair('/en-us/fiat-crypto/trade/buy-usdt')).toBeNull();
    expect(currentPair('/en-us/fiat-crypto/trade/buy-usdt-usd')).toBeNull();
  });

  test('opens the coin page with a locale, which HTX requires', () => {
    const previous = globalThis.location;
    (globalThis as any).location = new URL('https://www.htx.com/trade/trx_usdt');
    try {
      expect(depositUrl('htx', 'TRX')).toBe('https://www.htx.com/en-us/finance/deposit/trx/');
      expect(withdrawUrl('htx', 'TRX')).toBe('https://www.htx.com/en-us/finance/withdraw/trx/');
      (globalThis as any).location = new URL('https://www.htx.com/tr-tr/trade/trx_usdt');
      expect(depositUrl('htx', 'TRX')).toBe('https://www.htx.com/tr-tr/finance/deposit/trx/');
    } finally {
      (globalThis as any).location = previous;
    }
  });
});
