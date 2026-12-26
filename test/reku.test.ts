import { describe, expect, test } from 'bun:test';
import { rekuInfoFrom } from '../src/lib/coininfo/reku';

// Trimmed from api.reku.id /v2/pages/fee, /v2/coins and /v3/market (Dec 2026).
const fees = {
  coins_fee: {
    values: [
      { account_code: 'BTC', send_minimum: 0.0004, send_maximum: 1, chains: [{ chain_name: 'Bitcoin Network', external_fee: 0.00003 }] },
      {
        account_code: 'USDT', send_minimum: 2, send_maximum: 150000, chains: [
          { chain_name: 'BNB Smart Chain', external_fee: 0 },
          { chain_name: 'Tron/ TRC20', external_fee: 1 },
          { chain_name: 'Ethereum/ERC20', external_fee: 0.7 },
        ],
      },
      { account_code: 'VANA', send_minimum: 2, send_maximum: 10, chains: [{ chain_name: 'Vana Network', external_fee: 0.06 }] },
    ],
  },
};
const coins = {
  result: [
    { accountcode: 'BTC', enablecreatewallet: 1, enablesendfund: 1 },
    { accountcode: 'USDT', enablecreatewallet: 1, enablesendfund: 1 },
    { accountcode: 'VANA', enablecreatewallet: 0, enablesendfund: 1 },
  ],
};
const market = [{ cd: 'BTC', c: 905310000 }, { cd: 'USDT', c: 18488 }];

describe('rekuInfoFrom', () => {
  test('lists every network with its own fee; a zero fee stays zero', () => {
    const info = rekuInfoFrom(fees, coins, market, 'usdt');
    expect(info.chains.map((chain) => [chain.name, chain.fee])).toEqual([
      ['BNB Smart Chain', 0], ['Tron/TRC20', 1], ['Ethereum/ERC20', 0.7],
    ]);
    expect(info.chains[1]).toMatchObject({ deposit: true, withdraw: true, minWithdraw: 2, maxWithdraw: 150000 });
    expect(info.priceIdr).toBe(18488);
  });

  test('applies the coin-level switches', () => {
    const info = rekuInfoFrom(fees, coins, market, 'VANA');
    expect(info.deposit).toBe(false);
    expect(info.withdraw).toBe(true);
    expect(info.chains[0]).toMatchObject({ deposit: false, withdraw: true });
    expect(info.priceIdr).toBeNull();
  });

  test('works without the market payload and never reports an unknown coin as open', () => {
    expect(rekuInfoFrom(fees, coins, null, 'BTC').priceIdr).toBeNull();
    const unknown = rekuInfoFrom(fees, coins, market, 'NOPE');
    expect(unknown.chains).toHaveLength(0);
    expect(unknown.deposit).toBe(false);
    expect(unknown.withdraw).toBe(false);
  });
});
