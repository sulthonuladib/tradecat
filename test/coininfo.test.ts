import { describe, expect, test } from 'bun:test';
import {
  binanceInfoFrom,
  bitgetInfoFrom,
  bybitInfoFrom,
  gateInfoFrom,
  kucoinInfoFrom,
  lbankInfoFrom,
  mexcInfoFrom,
  okxInfoFrom,
} from '../src/lib/coininfo';

describe('gateInfoFrom', () => {
  const gateChains = [
    {
      chain: 'BTC',
      name_en: 'Bitcoin',
      is_disabled: 0,
      is_deposit_disabled: 0,
      is_withdraw_disabled: 0,
      withdraw_amount_min: '0.0005',
    },
    {
      chain: 'BSC',
      name_en: 'BNB Smart Chain(BEP20)',
      is_disabled: 0,
      is_deposit_disabled: 0,
      is_withdraw_disabled: 1,
      withdraw_amount_min: '0.0005',
    },
    {
      chain: 'OLD',
      name_en: 'Retired chain',
      is_disabled: 1,
      is_deposit_disabled: 0,
      is_withdraw_disabled: 0,
      withdraw_amount_min: '1',
    },
  ];

  const feeBody = {
    code: 0,
    message: 'success',
    data: {
      page: 1,
      page_size: 50,
      total_count: 5741,
      list: [
        {
          coin: 'BTC',
          name_en: 'Bitcoin',
          chains: [
            {
              chain: 'BTC',
              name_en: 'Bitcoin',
              withdraw_txfee: '0.00003000',
              withdraw_fee_percent: '',
              is_deposit_disabled: 0,
              is_withdraw_disabled: 0,
              withdraw_amount_mini: '0.0005',
              deposit_txfee: 0,
              status: 'available',
            },
            {
              chain: 'BSC',
              name_en: 'BNB Smart Chain(BEP20)',
              withdraw_txfee: '0.00000800',
              withdraw_fee_percent: '',
              is_deposit_disabled: 0,
              is_withdraw_disabled: 1,
              withdraw_amount_mini: '0.0005',
              deposit_txfee: 0,
              status: 'available',
            },
            {
              chain: 'TRX',
              name_en: 'Tron(TRC20)',
              withdraw_txfee: '1',
              withdraw_fee_percent: '1.5',
              is_deposit_disabled: 0,
              is_withdraw_disabled: 0,
              withdraw_amount_mini: '1',
              deposit_txfee: 0,
              status: 'available',
            },
          ],
        },
        { coin: 'WBTC', name_en: 'Wrapped Bitcoin', chains: [{ chain: 'ETH', withdraw_txfee: '9' }] },
      ],
    },
  };

  test('reads chains, flags, fees and percentages from the public fee table', () => {
    const info = gateInfoFrom(feeBody, 'BTC');
    expect(info.needsLogin).toBe(false);
    expect(info.priceUsdt).toBeNull();
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'BSC', 'TRX']);

    const btc = info.chains.find((chain) => chain.name === 'BTC');
    expect(btc).toMatchObject({ deposit: true, withdraw: true, fee: 0.00003, feePercent: null, minWithdraw: 0.0005 });

    const bsc = info.chains.find((chain) => chain.name === 'BSC');
    expect(bsc).toMatchObject({ deposit: true, withdraw: false, fee: 0.000008 });

    // A percentage fee is kept next to the fixed one.
    expect(info.chains.find((chain) => chain.name === 'TRX')).toMatchObject({ fee: 1, feePercent: 1.5 });

    // `keyword` is a search: only the exact coin is used, not WBTC.
    expect(info.chains.some((chain) => chain.name === 'ETH')).toBe(false);
  });

  test('merges the public chain list for chains the fee table omits', () => {
    const info = gateInfoFrom(feeBody, 'BTC', gateChains);
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'BSC', 'TRX', 'OLD']);

    // The fee table wins for the chains it knows.
    expect(info.chains.find((chain) => chain.name === 'BSC')?.withdraw).toBe(false);
    expect(info.chains.find((chain) => chain.name === 'BTC')?.fee).toBe(0.00003);

    // A retired chain from the public list is closed for both directions.
    expect(info.chains.find((chain) => chain.name === 'OLD')).toMatchObject({ deposit: false, withdraw: false, fee: null });
  });

  test('falls back to status only when the fee table is unavailable', () => {
    const info = gateInfoFrom(null, 'BTC', gateChains);
    expect(info.needsLogin).toBe(false);
    expect(info.chains).toHaveLength(3);
    expect(info.chains.every((chain) => chain.fee === null)).toBe(true);
    expect(info.chains[0]?.minWithdraw).toBe(0.0005);
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
  });

  test('ignores the retired json_svr plain-text stub', () => {
    // The old gateway answers 200 + application/json with `getWithdrawChainsInfo, , `.
    const info = gateInfoFrom('getWithdrawChainsInfo, , ', 'BTC', gateChains);
    expect(info.chains).toHaveLength(3);
    expect(info.chains.every((chain) => chain.fee === null)).toBe(true);
  });

  test('reports nothing for a coin the fee table does not list', () => {
    const info = gateInfoFrom(feeBody, 'NOPE');
    expect(info.chains).toHaveLength(0);
    expect(info.source).toBe('gate:getCoinsDepositWithdrawFee');
  });
});

describe('mexcInfoFrom', () => {
  const body = {
    code: 0,
    data: {
      currencyPrice: '77000',
      chains: [
        {
          chainName: 'BTC',
          enableDeposit: true,
          enableWithdraw: true,
          withdrawFee: '0.0005',
          withdrawMin: '0.001',
          withdrawMax: '10',
        },
        {
          chainName: 'BSC',
          enableDeposit: true,
          enableWithdraw: false,
          withdrawFee: '0.0001',
          withdrawMin: '0.0005',
        },
      ],
    },
  };

  test('reads chainName / enableWithdraw / withdrawFee / currencyPrice', () => {
    const info = mexcInfoFrom(body, 'BTC');
    expect(info.needsLogin).toBe(false);
    expect(info.priceUsdt).toBe(77000);
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
    expect(info.chains).toEqual([
      {
        name: 'BTC',
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0005,
        feePercent: null,
        minWithdraw: 0.001,
        maxWithdraw: 10,
      },
      {
        name: 'BSC',
        deposit: true,
        withdraw: false,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0001,
        feePercent: null,
        minWithdraw: 0.0005,
        maxWithdraw: null,
      },
    ]);
  });

  test('accepts a map of chains and snake_case aliases', () => {
    const info = mexcInfoFrom(
      {
        code: 0,
        data: {
          currency_price: '2.5',
          chains: {
            a: { network: 'eth', deposit_enable: 1, withdraw_enable: 0, withdraw_fee: '0.4' },
          },
        },
      },
      'XYZ',
    );
    expect(info.priceUsdt).toBe(2.5);
    expect(info.chains).toHaveLength(1);
    expect(info.chains[0]).toMatchObject({ name: 'ETH', deposit: true, withdraw: false, fee: 0.4 });
  });

  test('reports a login requirement instead of throwing', () => {
    const info = mexcInfoFrom({ code: 401, msg: 'User not log in.' }, 'BTC');
    expect(info.needsLogin).toBe(true);
    expect(info.chains).toEqual([]);
  });
});


describe('binanceInfoFrom', () => {
  const body = {
    code: '000000',
    data: [
      {
        coin: 'BTC',
        depositAllEnable: true,
        withdrawAllEnable: true,
        networkList: [
          { network: 'BTC', depositEnable: true, withdrawEnable: true, withdrawFee: '0.0002', withdrawMin: '0.001', withdrawMax: '10' },
          { network: 'BSC', depositEnable: true, withdrawEnable: false, withdrawFee: '0.0001', withdrawMin: '0.0005' },
        ],
      },
    ],
  };

  test('reads networkList flags and fees', () => {
    const info = binanceInfoFrom(body, 'BTC');
    expect(info.needsLogin).toBe(false);
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
    expect(info.chains).toEqual([
      {
        name: 'BTC',
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0002,
        feePercent: null,
        minWithdraw: 0.001,
        maxWithdraw: 10,
      },
      {
        name: 'BSC',
        deposit: true,
        withdraw: false,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0001,
        feePercent: null,
        minWithdraw: 0.0005,
        maxWithdraw: null,
      },
    ]);
  });

  test('marks an unlisted coin instead of throwing', () => {
    const info = binanceInfoFrom(body, 'NOPE');
    expect(info.chains).toEqual([]);
    expect(info.source).toContain('not listed');
  });
});

describe('kucoinInfoFrom', () => {
  test('reads chainName / isWithdrawEnabled / withdrawMinFee', () => {
    const info = kucoinInfoFrom(
      {
        code: '200000',
        data: {
          currency: 'BTC',
          chains: [
            {
              chainName: 'BTC',
              isDepositEnabled: true,
              isWithdrawEnabled: true,
              withdrawMinFee: '0.00009',
              withdrawMinSize: '0.00018',
            },
            {
              chainName: 'KCC',
              isDepositEnabled: false,
              isWithdrawEnabled: false,
              withdrawMinFee: '0.00001',
              withdrawMinSize: '0.0001',
            },
          ],
        },
      },
      'BTC',
    );
    expect(info.needsLogin).toBe(false);
    expect(info.chains).toEqual([
      {
        name: 'BTC',
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.00009,
        feePercent: null,
        minWithdraw: 0.00018,
        maxWithdraw: null,
      },
      {
        name: 'KCC',
        deposit: false,
        withdraw: false,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.00001,
        feePercent: null,
        minWithdraw: 0.0001,
        maxWithdraw: null,
      },
    ]);
  });
});

describe('bybitInfoFrom', () => {
  test('reads result.rows[].chains[] with string flags', () => {
    const info = bybitInfoFrom(
      {
        ret_code: 0,
        result: {
          rows: [
            {
              coin: 'BTC',
              chains: [
                { chain: 'BTC', chainDeposit: '1', chainWithdraw: '1', withdrawFee: '0.0002', withdrawMin: '0.001', withdrawMax: '5' },
                { chain: 'ETH', chainDeposit: '0', chainWithdraw: '1', withdrawFee: '0.0003' },
              ],
            },
          ],
        },
      },
      'BTC',
    );
    expect(info.needsLogin).toBe(false);
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'ETH']);
    expect(info.chains[0]).toMatchObject({ deposit: true, withdraw: true, fee: 0.0002, minWithdraw: 0.001, maxWithdraw: 5 });
    expect(info.chains[1]).toMatchObject({ deposit: false, withdraw: true, fee: 0.0003 });
  });

  test('reports the session requirement', () => {
    const info = bybitInfoFrom({ ret_code: 10007, ret_msg: 'User authentication failed.' }, 'BTC');
    expect(info.needsLogin).toBe(true);
    expect(info.chains).toEqual([]);
  });
});


describe('okxInfoFrom', () => {
  test('reads ccy / chain / canDep / canWd / minWd / maxWd / fee', () => {
    const info = okxInfoFrom(
      {
        code: '0',
        data: [
          { ccy: 'BTC', chain: 'BTC', canDep: true, canWd: true, minWd: '0.001', maxWd: '10', fee: '0.0001' },
          { ccy: 'BTC', chain: 'BSC', canDep: '1', canWd: '0', minWd: '0.0005', fee: '', maxWd: '' },
        ],
      },
      'BTC',
    );
    expect(info.needsLogin).toBe(false);
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
    expect(info.chains).toEqual([
      {
        name: 'BTC',
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0001,
        feePercent: null,
        minWithdraw: 0.001,
        maxWithdraw: 10,
      },
      {
        name: 'BSC',
        deposit: true,
        withdraw: false,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: null,
        feePercent: null,
        minWithdraw: 0.0005,
        maxWithdraw: null,
      },
    ]);
  });

  test('reports the key/ session requirement instead of throwing', () => {
    const info = okxInfoFrom({ code: '50103', msg: 'Request header OK-ACCESS-KEY can not be empty.' }, 'BTC');
    expect(info.needsLogin).toBe(true);
    expect(info.chains).toEqual([]);
  });
});

describe('bitgetInfoFrom', () => {
  test('reads chains with string rechargeable / withdrawable flags and fees', () => {
    const info = bitgetInfoFrom(
      {
        code: '00000',
        data: [
          {
            coin: 'BTC',
            chains: [
              {
                chain: 'BTC',
                rechargeable: 'true',
                withdrawable: 'true',
                withdrawFee: '0.00002',
                minWithdrawAmount: '0.0005',
              },
              {
                chain: 'LIGHTNING',
                rechargeable: 'false',
                withdrawable: 'false',
                withdrawFee: '0.00001',
                minWithdrawAmount: '0.00002',
              },
            ],
          },
        ],
      },
      'BTC',
    );
    expect(info.needsLogin).toBe(false);
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'LIGHTNING']);
    expect(info.chains[0]).toMatchObject({
      deposit: true,
      withdraw: true,
      fee: 0.00002,
      minWithdraw: 0.0005,
    });
    expect(info.chains[1]).toMatchObject({ deposit: false, withdraw: false, fee: 0.00001 });
  });

  test('reports an API error instead of throwing', () => {
    const info = bitgetInfoFrom({ code: '40004', msg: 'Invalid symbol' }, 'NOPE');
    expect(info.error).toBe('Invalid symbol');
    expect(info.chains).toEqual([]);
  });
});

describe('lbankInfoFrom', () => {
  const deposit = {
    code: 200,
    message: 'Success!',
    data: {
      assetCode: 'btc',
      depositEnabled: true,
      chainList: [
        { chainName: 'btc', depositEnabled: true, minQty: '0.00001', depositCloseReason: null },
        { chainName: 'trc20', depositEnabled: false, minQty: '0.0001', depositCloseReason: '' },
      ],
    },
  };
  const withdraw = {
    result: 'true',
    msg: 'Success',
    data: [
      { assetCode: 'btc', chain: 'btc', min: '0.00005', fee: 0.00005, canWithDraw: true },
      { assetCode: 'btc', chain: 'trc20', min: '0.001', fee: 0.0001, canWithDraw: false },
      { assetCode: 'usdt', chain: 'erc20', min: '5', fee: 1, canWithDraw: true },
    ],
  };

  test('merges deposit flags with withdraw fees and minimums', () => {
    const info = lbankInfoFrom(deposit, withdraw, 'BTC');
    expect(info.needsLogin).toBe(false);
    expect(info.deposit).toBe(true);
    expect(info.withdraw).toBe(true);
    expect(info.source).toBe('lbank:withdrawConfigs + deposit/chains');
    expect(info.chains).toEqual([
      {
        name: 'BTC',
        deposit: true,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.00005,
        feePercent: null,
        minWithdraw: 0.00005,
        maxWithdraw: null,
      },
      {
        name: 'TRC20',
        deposit: false,
        withdraw: false,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: 0.0001,
        feePercent: null,
        minWithdraw: 0.001,
        maxWithdraw: null,
      },
    ]);
  });

  test('keeps deposit-only chains when the withdraw list is unavailable', () => {
    const info = lbankInfoFrom(deposit, null, 'BTC');
    expect(info.source).toBe('lbank:deposit/chains');
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'TRC20']);
    expect(info.chains[1]).toMatchObject({ deposit: false, withdraw: true, fee: null });
  });

  test('adds withdraw-only chains and ignores other coins', () => {
    const info = lbankInfoFrom(null, withdraw, 'BTC');
    expect(info.chains.map((chain) => chain.name)).toEqual(['BTC', 'TRC20']);
    expect(info.chains.find((chain) => chain.name === 'ERC20')).toBeUndefined();
    expect(info.chains[0]).toMatchObject({ fee: 0.00005, minWithdraw: 0.00005 });
  });
});
