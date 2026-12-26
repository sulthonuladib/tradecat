import { describe, expect, test } from 'bun:test';
import { tokocryptoInfoFrom } from '../src/lib/coininfo/tokocrypto';

// Trimmed from www.tokocrypto.com/v1/capital/configs?legalMoney=0 (BTC, Dec 2026).
// The same values appear in the withdrawal page's "Pilih jaringan" picker.
const BTC = {
  asset: 'BTC',
  depositEnable: 1,
  withdrawEnable: 1,
  networks: [
    { network: 'BSC', networkName: 'BNB Smart Chain (BEP20)', depositEnable: 1, withdrawEnable: 1,
      withdrawFee: '0.00000029', withdrawMin: '0.00000058', withdrawMax: '174',
      withdrawDesc: 'System Maintenance, Withdrawal is Temporarily Suspended' },
    { network: 'BTC', networkName: 'Bitcoin', depositEnable: 1, withdrawEnable: 1, withdrawFee: '0.00002', withdrawMin: '0.0001', withdrawMax: '500' },
    { network: 'ETH', networkName: 'Ethereum (ERC20)', depositEnable: 1, withdrawEnable: 1, withdrawFee: '0.0000064', withdrawMin: '0.000013', withdrawMax: '174' },
    { network: 'SEGWITBTC', networkName: 'BTC (SegWit)', depositEnable: 1, withdrawEnable: 0, withdrawFee: '0.001', withdrawMin: '0.002', withdrawMax: '10000000000' },
  ],
};

const body = (...assets: unknown[]) => ({ code: 0, msg: 'Success', data: { list: assets } });

describe('tokocryptoInfoFrom', () => {
  test('names chains like the network picker, with flags, fee and limits', () => {
    const info = tokocryptoInfoFrom(body({ asset: 'ETH', networks: [] }, BTC), 'btc');
    expect(info.chains.map((chain) => chain.name)).toEqual([
      'BNB Smart Chain (BEP20)', 'Bitcoin', 'Ethereum (ERC20)', 'BTC (SegWit)',
    ]);
    expect(info.chains[1]).toEqual({
      name: 'Bitcoin', deposit: true, withdraw: true, depositDelayed: false, withdrawDelayed: false,
      fee: 0.00002, feePercent: null, minWithdraw: 0.0001, maxWithdraw: 500,
    });
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
    expect(info.needsLogin).toBe(false);
    expect(info.error).toBeUndefined();
  });

  test('a suspended network is withdraw-disabled; maintenance text alone is not', () => {
    const info = tokocryptoInfoFrom(body(BTC), 'BTC');
    expect(info.chains[3]?.withdraw).toBe(false);
    expect(info.chains[3]?.deposit).toBe(true);
    expect(info.chains[0]?.withdraw).toBe(true);
  });

  test('every network closed: coin-level deposit and withdraw are off', () => {
    const closed = { ...BTC, networks: BTC.networks.map((n) => ({ ...n, withdrawEnable: 0, depositEnable: 0 })) };
    const info = tokocryptoInfoFrom(body(closed), 'BTC');
    expect(info.deposit).toBe(false);
    expect(info.withdraw).toBe(false);
    expect(info.chains).toHaveLength(4);
  });

  test('a coin missing from the list reports an error instead of green chips', () => {
    const info = tokocryptoInfoFrom(body(BTC), 'NOPE');
    expect(info.error).toBe('Coin is not listed on Tokocrypto');
    expect(info.chains).toHaveLength(0);
  });
});
