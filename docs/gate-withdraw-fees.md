# Gate withdrawal fees: why they disappeared (2026-11-28)

Research note, and the record of the fix released in **0.4.7**. The panel now
reads the public fee table described below; `json_svr` is gone from the code.

## Symptom

Panel on `gate.com` still lists the chains with `D✓ W✓` and the USDT/IDR rate,
but **no `fee …` row** under each chain, and **no "Log in to load network fees"
hint** either. Withdraw fees used to render as `fee 0,0005 BTC ≈ Rp. …`.

Per `src/lib/panel.ts`, the fee row is only drawn when
`chain.fee != null || chain.feePercent != null`, and the hint only when
`info.needsLogin`. So the screenshot means: chain list arrived, the fee request
"worked" (no login flag), yet every chain came back with `fee: null`.

## Root cause

`gateFeeBody()` in `src/lib/coininfo.ts` posts to the legacy servlet gateway:

```
POST /json_svr/query?u=116
body: type=getWithdrawChainsInfo&curr_type=BTC
```

That handler is **gone**. The endpoint still answers `200`, still sends
`Content-Type: application/json`, but the body is plain text, not JSON:

```
getWithdrawChainsInfo, , 
```

It just echoes the `type` param and two empty fields. Verified headless
(logged-out, `https://www.gate.com/fee` as the base page):

| request | response |
| --- | --- |
| `POST /json_svr/query?u=116` + `type=getWithdrawChainsInfo&curr_type=BTC` | `getWithdrawChainsInfo, , ` |
| same, `u=1 … u=200` (13 values tried) | identical stub for every `u` |
| body `action=…` / empty body / JSON body / GET | `, , ` (echo of whichever fields exist) |

Consequences in the current code:

1. `response.json()` throws `SyntaxError: Unexpected token 'g'`.
2. The throw is caught by `catch { log(...) }`, so `feeBody` stays `null`.
3. `gateInfoFrom(chainsRaw, null, coin)` sees no `feeBody`, so
   `needsLogin = false`, chains get `fee: null`.
4. Panel draws the chain rows without fees and without the login hint — exactly
   the screenshot.

Note this is *not* a login problem: the old code treated a login wall as a
JSON body with `resMsg.code = 1000`, and that no longer happens because the
response is not JSON at all. Any user, logged in or not, gets no fees.

## What gate uses now

While on the public `https://www.gate.com/fee` page (no login), the fee table
is fed by a **public, same-origin** endpoint in the new `api/web/v1` namespace:

```
GET /api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=BTC&page_size=50
```

Response (`code: 0`, no auth, no CSRF, no cookies needed):

```json
{
  "code": 0,
  "message": "success",
  "data": {
    "page": 1,
    "page_size": 50,
    "page_count": 115,
    "total_count": 5741,
    "list": [
      {
        "coin": "BTC",
        "name_en": "Bitcoin",
        "name_cn": "比特币",
        "chains": [
          {
            "chain": "BTC",
            "name_en": "Bitcoin",
            "name_cn": "Bitcoin",
            "withdraw_txfee": "0.00003000",
            "withdraw_fee_percent": "",
            "is_deposit_disabled": 0,
            "is_withdraw_disabled": 0,
            "deposit_amount_mini": "0.000006",
            "withdraw_amount_mini": "0.0005",
            "deposit_txfee": 0,
            "isTag": 0,
            "status": "available"
          }
        ]
      }
    ]
  }
}
```

Live values at the time of writing (screenshot pair `BTC/USDT`, price
59,810.9 USDT, rate 18.229):

| chain | `withdraw_txfee` | in rupiah |
| --- | --- | --- |
| BTC | 0.00003 | ≈ Rp 32.700 |
| BSC | 0.000008 | ≈ Rp 8.700 |

### Field notes

- `keyword` filters by coin (or chain) name; it is a *search*, not an exact
  match — `keyword=BTC` returns 27 rows (BTC, WBTC, BTCB, …), so the caller has
  to pick `list.find(row => row.coin === coin.toUpperCase())`.
- Pagination is over **chains**, not coins: `total_count` 5741 with
  `page_count` 115 and `page_size` 50. `page_size` accepts 100/200 but the
  returned `list` length is the number of *coins* covered by that many chain
  rows, so pages are ragged. Always use `keyword` for a single coin.
- `withdraw_fee_percent` is `""` for most coins (map to `null`, not `0`).
- `withdraw_txfee` is a string and can be `""` for a chain with no fixed fee.
- `status` was `"available"` on all 190 chain rows sampled across several
  pages; the per-chain `is_deposit_disabled` / `is_withdraw_disabled` flags are
  the real source of the `D✓/W✓` state.
- `deposit_txfee` exists but was `0` everywhere sampled.
- Chain codes match what `wallet/currency_chains` uses (`BTC`, `BSC`, `ETH`,
  `ARBEVM`, `BASEEVM`, `TRX`, …), so the current `chainNameOf()` merge key
  keeps working.

### Still fine

`GET https://api.gateio.ws/api/v4/wallet/currency_chains?currency=BTC`
(public, CORS-enabled) is unchanged and still returns the chain list plus
`withdraw_amount_min`. It just never carried fees. `spot/tickers` for
`priceUsdt` is unchanged.

`GET https://api.gateio.ws/api/v4/wallet/withdraw_status` now demands
`Timestamp`, `KEY` and `SIGN` headers (`Missing required header: Timestamp` →
`KEY`), i.e. API-key only. Not usable from the page session.

## Suggested fix

Implemented in 0.4.7 as described here.

Replace the fee source, keep the shape of `gateInfoFrom`:

1. `gateFeeBody(coin)` → `GET /api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=<coin>&page_size=50`
   (same-origin `fetch`, `credentials: 'same-origin'`), find the exact coin in
   `data.list`, return its `chains` array.
2. In `gateInfoFrom`, read the fee payload as
   `chains[].withdraw_txfee` / `withdraw_fee_percent` /
   `withdraw_amount_mini` (the `datas.rate_usdt` branch dies with the old
   endpoint; `priceUsdt` comes from the ticker).
3. `needsLogin` can stay in the model (MEXC/Bybit use it) but gate never sets
   it again — the "Log in to load network fees" hint becomes unreachable for
   gate, which is correct now.
4. Because the payload already carries `is_deposit_disabled`,
   `is_withdraw_disabled`, `withdraw_amount_mini` and `deposit_amount_mini`,
   gate can drop the `api.gateio.ws` `currency_chains` call entirely (one
   request per coin instead of two, no cross-origin dependency). Keeping it as
   a fallback is fine if the new endpoint ever needs `keyword` tweaks.
5. Bump the cache prefix (`coininfo.v2` → `v3`) so the stored `fee: null`
   entries are discarded on update, and update `README.md` (endpoint table) and
   `CHANGELOG.md`.
6. Tests: point `test/fixtures/coininfo-gate.html` at the new endpoint and add
   a `gateInfoFrom` case for the new payload (fee, percent, `""` fee, disabled
   chain), plus the "fee payload is the retired text stub" case so the old
   failure mode is covered.

## How this was checked

Headless Chromium (CDP) against `https://www.gate.com/trade/BTC_USDT` and
`https://www.gate.com/fee`, plus in-page `fetch` calls so the responses come
with gate's own cookies/headers. Node/Bun `fetch` to `www.gate.com` is blocked
by the edge (403), which is why the probes ran inside the page.
