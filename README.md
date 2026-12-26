# TradeCat · IDR Orderbook

**See every crypto orderbook in rupiah.** TradeCat adds the IDR price beside each
price, turns the Total column into IDR volume, and shows each coin's deposit and
withdraw networks, limits and fees in a small panel.

A mandatory rate updater keeps the shared USDT → IDR rate fresh, plus either the
**full orderbook script** (all exchanges) or **one per-exchange script** (a real
code split for that exchange only).

**Works on:** [gate.com](https://www.gate.com/trade/BTC_USDT) ·
[MEXC](https://www.mexc.fm/exchange/BTC_USDT) ·
[Binance](https://www.binance.com/en/trade/BTC_USDT) ·
[KuCoin](https://www.kucoin.com/trade/BTC-USDT) ·
[Bybit](https://www.bybit.com/en/trade/spot/BTC/USDT) ·
[OKX](https://www.okx.com/trade-spot/btc-usdt) ·
[Bitget](https://www.bitget.com/spot/BTCUSDT) ·
[LBank](https://www.lbank.com/trade/btc_usdt) ·
[HTX](https://www.htx.com/trade/btc_usdt) ·
[Indodax](https://indodax.com/market/BTCIDR) ·
[Mobee](https://mobee.com/app/spot-trade/ADA-IDR) ·
[Tokocrypto](https://www.tokocrypto.com/id/trade/BTC_IDR) ·
[Reku](https://reku.id/trade/BTC-IDR)

**Install:** [INSTALL.md](INSTALL.md) · [docs site](https://sulthonuladib.github.io/tradecat/) · about a minute.

## What you get

- **IDR prices** beside the orderbook price on both sides, with full or compact
  formatting so the number fits inside the row.
- **IDR totals.** The Total column is replaced with the rupiah value; Binance's
  Amount/Cumulative setting is followed too.
- **Deposit / withdraw panel** for the current coin: chain status (`D✓ W✓`),
  min/max, withdrawal fee in coin **and rupiah**, plus Deposit/Withdraw buttons.
- **Bybit's canvas book** gets a converted IDR orderbook fed by Bybit's own
  depth worker and styled like the native panel: 24px rows with the same level
  count, gold IDR values, and a B/S pressure bar at the bottom. It sits on the
  right of the native orderbook (the chart and native book shift left), drags
  like a normal panel, and snaps back with its dock button.
- **OKX's canvas book** gets the same treatment from OKX's public `books` feed
  (snapshot + updates), with the public REST orderbook as a fallback. The whole
  left column is narrowed, the native book slides left, and the converted book
  is inserted into OKX's FlexLayout on its right, so it is part of the page
  layout rather than an overlay. Its header uses OKX's own tab bar, toolbar and
  plain column headings, its rows use OKX's 23px row height and the same level
  count, and a native-style B/S bar fills the bottom, so the two books line up
  row for row.
- **LBank's canvas book** is a twin of the native panel. `lib/lbank.ts` wraps
  `Worker.prototype.postMessage` at document-start and reads the exact `RENDER`
  rows LBank is about to paint (price, amount, cumulative sum and per-level
  ratio), so both sides use the same 20px row height and the same 10 levels per
  side. The converted block is inserted into LBank's flex layout on the right of
  the native order-book block: the native block keeps its width, the chart gets
  narrower, and the tab/ops/column/mid/ratio-bar geometry matches the native
  panel pixel for pixel. Price and volume follow the shared
  `idr.priceFormat` / `idr.volumeFormat` (`full`, `compact`, `auto`), prefix,
  fit and colour settings, just like the DOM orderbooks. If no worker frame
  arrives, the public `/v2/depth.do` endpoint is polled instead.
- **Indodax**, already priced in rupiah, gets a compact card with the last
  price, **1% margin**, network and withdrawal fee — each on its own row.
- **Mobee**, also priced in rupiah, gets only the deposit / withdraw panel with
  every network of the coin. **Tokocrypto** and **Reku** get the same
  panel; Reku's status is per coin, its fees per network.
- **One rate, one updater + one orderbook script.** The updater refreshes
  USDT/IDR every 15 minutes; the orderbook reads it from shared storage, no
  reload needed.

Tested against live layouts of the exchanges. Nothing depends on hashed
class names: the engine finds the rows and re-checks `price × amount ≈ total`
(or maps columns positionally where an exchange wants that), so a redesign is a
rescan, not a rewrite. See [How the orderbook detection works](#how-the-orderbook-detection-works).

---

## Install (ScriptCat)

Full walkthrough: **[INSTALL.md](INSTALL.md)** · docs: **<https://sulthonuladib.github.io/tradecat/>**

1. Install [ScriptCat](https://docs.scriptcat.org/).
2. Install the **rate updater first** (mandatory):

   [tradecat-rate-updater.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-rate-updater.user.js)

   It refreshes USDT → IDR every 15 minutes and writes it into shared storage.
   Without it, TradeCat falls back to `idr.fallbackRate` and shows
   **install rate updater** in the panel.
3. Install **one** orderbook script:

   | Script | Install link | Purpose |
   | --- | --- | --- |
   | `TradeCat · IDR Orderbook` (full) | [tradecat-idr.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr.user.js) | every exchange |
   | Gate | [tradecat-idr-gate.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-gate.user.js) | Gate only |
   | MEXC | [tradecat-idr-mexc.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-mexc.user.js) | MEXC only |
   | Binance | [tradecat-idr-binance.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-binance.user.js) | Binance only |
   | KuCoin | [tradecat-idr-kucoin.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-kucoin.user.js) | KuCoin only |
   | Bybit | [tradecat-idr-bybit.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-bybit.user.js) | Bybit only |
   | OKX | [tradecat-idr-okx.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-okx.user.js) | OKX only |
   | Bitget | [tradecat-idr-bitget.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-bitget.user.js) | Bitget only |
   | LBank | [tradecat-idr-lbank.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-lbank.user.js) | LBank only |
   | HTX | [tradecat-idr-htx.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-htx.user.js) | HTX only |
   | Indodax | [tradecat-idr-indodax.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-indodax.user.js) | Indodax only |
   | Mobee | [tradecat-idr-mobee.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-mobee.user.js) | Mobee only |
   | Tokocrypto | [tradecat-idr-tokocrypto.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-tokocrypto.user.js) | Tokocrypto only |
   | Reku | [tradecat-idr-reku.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-reku.user.js) | Reku only |

   Every per-exchange file contains only that exchange's adapter/canvas hook,
   coin provider and the shared engine. The full script is the only bundle that
   contains every exchange.

   > **Never install the full script and a per-exchange script together.** You
   > get duplicate panels and duplicate orderbook decorations.

4. Open a trade page, e.g. <https://www.gate.com/trade/BTC_USDT>, and refresh
   once.

All scripts declare `@storageName tradecat`, which is how they share the rate
(ScriptCat specific feature). New releases are GitHub Release assets; the
`@updateURL` / `@downloadURL` fields point at
`releases/latest/download/<file>`.

> Upgrading from 0.4.x? Old scripts pointed at `raw.githubusercontent.com/.../main/dist/`.
> Remove them and reinstall 0.5.0 once from the links above.

---

## Configuration

Everything is a ScriptCat **UserConfig** entry, so it shows up as a settings form
in the dashboard (**script → Settings**, or the `TradeCat: open settings` menu
command):

| Key | Default | Meaning |
| --- | --- | --- |
| `idr.fallbackRate` | `18000` | used only when no cached rate exists |
| `idr.priceFormat` | `full` | `full` = `1.407.000.000`, `compact` = `1,41 M` |
| `idr.volumeFormat` | `full` | `full`, `compact`, or `auto` (compact when long) |
| `idr.prefix` | `` (empty) | set to `Rp` if you want `Rp1.407.000.000` |
| `idr.priceColor` | `#ead05a` | colour of the IDR price badge (empty = inherit the row's red/green) |
| `idr.volumeColor` | `#ead05a` | colour of the converted Total column (empty = inherit) |
| `idr.fit` | `true` | degrade to compact (`1,44 M`) instead of clipping when the cell is too narrow |
| `idr.showPrice` | `true` | show IDR next to the price |
| `idr.convertTotal` | `true` | replace `Total (USDT)` with IDR volume |
| `idr.ttlHours` | `6` | how long a cached rate counts as fresh |
| `idr.enableNetworkRate` | `false` | let the main script fetch the rate itself |
| `coin.panel` | `true` | show the deposit/withdraw panel |
| `coin.showChains` | `true` | list chains with `D✓ W✓` flags |
| `coin.position` | `bottom-left` | panel anchor (it is draggable too) |

Console helpers: `TradeCat.describe()`, `TradeCat.rescan()`, `TradeCat.rate()`,
`TradeCat.setRate(18085)`.

---

## Where the deposit / withdraw data comes from

gate publishes its per-chain fee table publicly (it is what `gate.com/fee`
renders); the other exchanges expose more or less of the same data:

| Exchange | Endpoint | Gives |
| --- | --- | --- |
| gate | `GET /api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=COIN&page_size=50` (public) | `data.list[].chains[]` (`chain`, `withdraw_txfee`, `withdraw_fee_percent`, `is_deposit_disabled`, `is_withdraw_disabled`, `withdraw_amount_mini`) |
| gate | `GET /wallet/currency_chains?currency=COIN` (public, fallback) | chain list, deposit/withdraw flags, min withdraw, when the fee table is unavailable |
| MEXC | `GET /api/platform/asset/api/asset/spot/currency/v3?currency=COIN` | `data.chains[]` (`chainName`, `enableDeposit`, `enableWithdraw`, `withdrawFee`, `withdrawMin`), `data.currencyPrice` |
| Binance | `GET /bapi/capital/v1/public/capital/getNetworkCoinAll` (public) | `data[].networkList[]` (`network`, `depositEnable`, `withdrawEnable`, `withdrawFee`, `withdrawMin`, `withdrawMax`) |
| KuCoin | `GET /api/v3/currencies/COIN` (public) | `data.chains[]` (`chainName`, `isDepositEnabled`, `isWithdrawEnabled`, `withdrawMinFee`, `withdrawMinSize`) |
| Bybit | `GET api2 /v3/private/cht/asset-common/coin-config` (session) | `result.rows[].chains[]` (`chain`, `chainDeposit`, `chainWithdraw`, `withdrawFee`, `withdrawMin`, `withdrawMax`) |
| OKX | `GET /api/v5/asset/currencies?ccy=COIN` (API key/session) | `data[]` (`chain`, `canDep`, `canWd`, `minWd`, `maxWd`, `fee`) |
| Bitget | `GET api/v2/spot/public/coins?coin=COIN` (public) | `data[].chains[]` (`chain`, `rechargeable`, `withdrawable`, `withdrawFee`, `minWithdrawAmount`) |
| LBank | `GET api.lbkex.com/v2/withdrawConfigs.do?assetCode=COIN` (public) | `data[]` (`chain`, `fee`, `min`, `canWithDraw`) |
| LBank | `GET /lbk-api/coin-wallet-center/wallet/deposit/chains?assetCode=COIN` (public) | `data.chainList[]` (`chainName`, `depositEnabled`, `minQty`, `depositCloseReason`) |
| HTX | `GET api.huobi.pro/v2/reference/currencies?currency=coin` (public) | `data[].chains[]` (`displayName`, `depositStatus`, `withdrawStatus`, `transactFeeWithdraw` or `transactFeeRateWithdraw`, `minWithdrawAmt`, `maxWithdrawAmt`) |
| Mobee | `GET api.mobee.com/api/CurrencySettings` (public) | `data[]` (`shortName`, `networkName`, `depositEnabled`, `withdrawalEnabled`, `withdrawalServiceChargeFixed`); extra networks are numbered coins (`USDT1`, `USDT2`, …) |
| Mobee | `GET api.mobee.com/api/Get_Withdrawal_Limits?type=Exclusive` (public) | `data[]` (`currency`, `minWithdrawalLimit`) |
| Tokocrypto | `GET www.tokocrypto.com/v1/capital/configs?legalMoney=0` (public) | `data.list[].networks[]` (`networkName`, `depositEnable`, `withdrawEnable`, `withdrawFee`, `withdrawMin`, `withdrawMax`) |
| Reku | `GET api.reku.id/v2/pages/fee` (public) | `coins_fee.values[]` (`account_code`, `send_minimum`, `send_maximum`, `chains[].chain_name`, `chains[].external_fee`) |
| Reku | `GET api.reku.id/v2/coins` (public) | `result[]` (`accountcode`, `enablecreatewallet` = deposit, `enablesendfund` = withdraw); per coin, not per network |

Binance returns every coin in one payload, so the script keeps one copy for ten
minutes instead of re-downloading it per coin. Bybit's endpoint is session
backed and OKX's asset endpoint requires an API key/session, so a logged-out tab
shows `Log in to load network fees` while the orderbook panel keeps working.
Prices for the fee conversion come from the public tickers
(`api.binance.com`, `api.kucoin.com`, `api.bybit.com`, `www.okx.com`,
`api.bitget.com`, `api.lbkex.com`, `api.huobi.pro`). Mobee has its own IDR books
(`api.mobee.com/market/get-market-summary`), and so does Reku
(`api.reku.id/v3/market`), so their fees use that rupiah price and not the
USDT/IDR rate. Tokocrypto fees use the last trade of its own IDR pair
(`www.tokocrypto.com/open/v1/market/agg-trades`).

gate's fee table used to sit behind the session gateway
`POST /json_svr/query?u=116` (`type=getWithdrawChainsInfo`). That handler is
retired: it answers `200` with `Content-Type: application/json` but a plain-text
body (`getWithdrawChainsInfo, , `), which made `response.json()` throw and the
fees vanish silently. The script now reads the public fee table and only falls
back to `wallet/currency_chains` for status when that table is unavailable.

Indodax is handled outside this table: its `/finance/<COIN>` page (login only)
provides `#withdraw_fee_value` and `#withdraw_network`, exactly like the
reference script; the price and lowest ask come from
`https://indodax.com/api/ticker/<pair>`.

The fee is shown as `fee 0,0005 BTC ≈ Rp. 712.250`
(`fee × priceUsdt × USDT/IDR rate`). The panel footer shows the rate itself as
gold `1 USDT = Rp. 18.500`. If the fee endpoint needs a login (Bybit, Indodax),
the panel still lists networks and status and says so; the chips go neutral
instead of claiming green. Results are cached for 10 minutes under
`coininfo.v3.*`.

## The rate contract (promise based)

`src/lib/rate.ts` exposes:

```ts
getUsdtIdrRate(options): Promise<RateSnapshot>  // fresh cache → network → stale cache → constant
currentRate(): RateSnapshot
rateValue(): number
onRateChange(cb): () => void
saveRate(rate, source): RateSnapshot
```

Order of resolution:

1. fresh value from storage (`idr.rate` + `idr.updatedAt`, TTL = `idr.ttlHours`)
2. optional network sources (`RATE_SOURCES` in `src/lib/rate.ts`:
   Indodax `usdtidr` → CoinGecko) — only when `idr.enableNetworkRate` is on
3. stale stored value
4. `idr.fallbackRate` / `DEFAULT_USDT_IDR`

Storage keys (GM storage, mirrored to `localStorage` as `tradecat:<key>`):

| Key | Type | Example |
| --- | --- | --- |
| `idr.rate` | number | `18085` |
| `idr.updatedAt` | number (epoch ms) | `1793556263000` |
| `idr.source` | string | `indodax` |

So writing your own updater is a three-liner — anything that sets those keys
works (another userscript, a cron job + a tiny page script, or the console):

```js
localStorage.setItem('tradecat:idr.rate', JSON.stringify(18085));
localStorage.setItem('tradecat:idr.updatedAt', JSON.stringify(Date.now()));
localStorage.setItem('tradecat:idr.source', JSON.stringify('my-source'));
```

The main script re-reads storage every 30s and on `storage` events, then
re-renders the orderbook — no page reload needed.

---

## How the orderbook detection works

Locating rows is per exchange (`src/lib/exchanges/`); rendering, rate changes and
re-renders are handled once by the engine (`src/lib/orderbook.ts`):

| Adapter | Anchor |
| --- | --- |
| gate | gate hints first (`#market-list…`, `*entrust*`, `*trade-grid*`, `*orderbook*`), then structure |
| mexc | `*orderbookItem*` rows, then `*asks*` / `*bids*` boxes, then structure |
| binance | `.row-content` rows (mapped by column so the product test is not required), then structure; follows `trd-orderbook-visual` (Amount/Cumulative) |
| kucoin | virtualised grid rows, mapped by column position (its Total column is cumulative, so the product check does not apply) |
| bybit | no DOM rows (canvas): `Worker.prototype.onmessage` is wrapped at document-start, the `spot.ob_` depth frames drive `lib/bybit.ts`, and the panel sits right of the native book with matching 24px rows and a B/S bar |
| okx | no DOM rows (canvas): `lib/okx.ts` subscribes to the public `books` WebSocket channel and falls back to `/api/v5/market/books`; the panel is a real FlexLayout column right of the native book, with matching 23px rows and a B/S bar |
| lbank | no DOM rows (canvas): `Worker.prototype.postMessage` is wrapped at document-start, the native `RENDER` rows drive `lib/lbank.ts`, and the panel is inserted as a flex sibling right of the native order-book block with matching 20px rows and a B/S bar; `depth.do` is the fallback |
| bitget | three-cell `<ul>` rows found structurally; the header `<ul>` is skipped by the numeric triple check |
| htx | `p.single-orderbook` rows, mapped by column position (its Sum column is a cumulative coin amount, like KuCoin) |
| generic | structure only |

The structural rule needs no class names:

1. a row is a child of a repeated sibling group, and each row holds 2-8 visible
   numbers,
2. `price × amount ≈ total` holds for one ordered triple in that row
   (tolerance = 2%, or the display rounding step),
3. at least two children of the parent agree on the same column layout, and at
   least 60% of the parent's children are row-like.

When an exchange offers a cumulative depth mode, the adapter marks each row with
`cumulative = { group, index }` (index 0 = best price). The engine then sums the
per-row totals along that group instead of showing each row's own total.
Binance's switch (`Order Book Display → Book Depth Visualization`) stores
`trd-orderbook-visual = "amount" | "cumulative"` in localStorage and the
Binance adapter reads it on every rescan, so toggling the exchange setting
updates the IDR totals without a reload.

The product check keeps the open-orders table, trade history and the buy/sell
ratio bar out. Row-density and row-containment checks stop a two-row side panel
from being mistaken for a two-row table. Rows with an extra numeric column
(change %, fee) still map correctly because the tightest column span wins and
the mapping has to agree across the whole list.

The IDR price is drawn in an **overlay layer** (`.tc-idr-layer`) anchored to the
row list, not injected into the exchange's cells. Exchanges re-render cells
constantly (React replaces text nodes and wipes unknown children; MEXC does it on
every tick), so anything inside a cell disappears immediately. The reference
scripts solved this by absolutely positioning a column of gold numbers; this
does the same, but computes the position from each row's live geometry
(`getBoundingClientRect`) instead of hardcoded pixel margins, so it adapts to any
panel width, row height or scroll position.

The badge starts immediately after the price text (never right-aligned inside
the cell, which could reach back over the USDT number) and the text is chosen
from the real gap before the amount: full IDR, then compact at the **same font
size** (`1,41 M`), then a tight compact. Full IDR keeps the price-style
precision: every digit below 1 (`0,08698`), three decimals from 1 to 9
(`4,334`), two decimals above (`21,40`, `40.649,58`), trailing zeros included.
The full IDR value always stays in the `title` tooltip, and `idr.fit` turns the
degradation off. Very narrow price cells fall back to the empty left side of the
right-aligned amount column.

The Total (USDT) leaf is rewritten in place, since the exchange owns that text
and the engine re-applies it right after a re-render.

It re-applies on a 500 ms heartbeat plus a document-level `MutationObserver`
(60 ms debounce), and repositions the overlay on scroll and resize. Cheap
locators (MEXC selectors) refresh every tick; structural scans are throttled
(gate ~0.5 s, generic ~0.8 s). Rows are re-mapped positionally each tick, so a
row caught mid-animation or recycled by a virtual list neither loses its badge
nor keeps a stale one.

Sub-cent prices written in collapsed notation (`0.0{4}1234`, `0.0₄123`) are
expanded before conversion, which gate uses for coins like SHIB.

**If a row stops converting**, run `TradeCat.describe()` in the console:

```json
{ "adapter": "mexc", "rows": 40, "sample": ["77,651.82 × 0.00125724 = 97.60"] }
```

`rows: 0` means the layout changed in a way the rule does not recognise — copy
one orderbook row element (DevTools → right click the row → *Copy → Copy
element*) and the adapter can be taught the new shape.

---

## Releasing & updates

ScriptCat updates work like this (see the [metadata docs](https://docs.scriptcat.org/en/docs/dev/meta/)):

- it fetches `@updateURL` and compares the `@version` in that file's metadata
  block with the installed version;
- **`@updateURL` only works when `@downloadURL` is also set** — both point at
  `https://github.com/sulthonuladib/tradecat/releases/latest/download/<file>`;
- a newer `@version` makes ScriptCat show an update prompt (or update silently,
  depending on the dashboard setting).

`dist/` is **not committed**. `.github/workflows/release.yml` builds, tests and
attaches all 15 scripts (full, one per exchange, rate updater) to a GitHub
Release on a `v*` tag.

```bash
bun run bump 0.5.0     # package.json only; rebuilds dist/
bun run check:dist
# add a CHANGELOG.md entry, then:
git add -A && git commit -m "Release 0.5.0"
git tag v0.5.0 && git push origin main --tags
```

Notes:

- The **version must change**, otherwise ScriptCat offers nothing.
- Asset filenames are stable (`tradecat-idr-gate.user.js`, …); only `@version`
  changes across releases.
- Local installs (**Import from file**) do not auto-update — re-import the file,
  or install from the release URL instead.
- Manual check: ScriptCat dashboard → script → **Check update**.
- 0.4.x installs pointed at `raw.githubusercontent.com/.../main/dist/`; they
  need a one-time manual reinstall of 0.5.0.
- The docs site is built from `site/` and deployed to
  <https://sulthonuladib.github.io/tradecat/> by
  `.github/workflows/docs.yml`.

## Development

```bash
bun install        # TypeScript + Bun types (dev only)
bun run build      # all 15 scripts → dist/ (metadata is generated)
bun run watch      # rebuild on change
bun run check:dist # metadata, filenames, per-exchange split and size
bun test           # unit tests (parsing / formatting)
bun run test:dom   # headless Chromium end-to-end tests against fixtures
bun run check      # tsc: src project + tooling project, both strict
bun run live https://www.gate.com/trade/BTC_USDT   # real page, real DOM
bun run live https://www.mexc.fm/exchange/BTC_USDT --shot /tmp/mexc.png
bun run live https://www.binance.com/en/trade/BTC_USDT
bun run live https://www.bybit.com/en/trade/spot/BTC/USDT --start   # worker hook needs document-start
bun run live https://www.okx.com/trade-spot/btc-usdt
bun run live https://www.bitget.com/spot/BTCUSDT
bun run live https://www.lbank.com/trade/btc_usdt --start   # worker hook needs document-start
bun run live https://www.htx.com/trade/btc_usdt
bun run live https://indodax.com/market/BTCIDR
bun run live https://mobee.com/app/spot-trade/ADA-IDR   # panel only: exits 1 because there are no rows to convert
bun run live https://www.tokocrypto.com/id/trade/BTC_IDR   # panel only
bun run live https://reku.id/trade/BTC-IDR   # panel only
```

`bun run live` launches headless Chromium (same CDP protocol Puppeteer uses, no
dependency), opens the page with a normal browser UA, injects `dist/` (`--start`
injects before page scripts, like `@run-at document-start`), and prints
rows / badges / covered / stale / unconverted / alignment. Gate's edge blocks
plain HTTP clients but not a real browser, so this is the reliable way to check a
layout change against the real exchange.

Two TypeScript projects: `tsconfig.json` compiles the userscript sources against
`DOM` only (no Bun/Node globals can leak in), `tsconfig.tools.json` compiles
`build.ts`, `scripts/` and the tests with Bun types. `tsconfig.base.json` holds
the shared strict flags (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`,
`verbatimModuleSyntax`, unused-locals errors, …).

Layout:

```
src/
  entries/                full + one entry per exchange (build targets)
  main.ts                 shared engine wiring; receives a SiteRuntime
  rate-updater.ts         entry: background/crontab rate refresher
  meta/base.meta.txt      common metadata lines
  meta/userconfig.txt     shared ==UserConfig== block
  meta/rate-updater.meta.txt
  lib/runtime.ts          SiteRuntime contract (site, early hook, book, coin info)
  lib/targets/            full runtime + one runtime per exchange (the code split)
  lib/format.ts           parse/format exchange numbers (incl. tiny prices)
  lib/rate.ts             rate promise + shared storage contract + docs hint
  lib/store.ts            GM storage / localStorage / GM_xmlhttpRequest
  lib/orderbook.ts        engine: render, fit, heartbeat, observers, debug
  lib/detect.ts           structural row detection (price × amount ≈ total)
  lib/dom.ts              injected-text filtering, leaf walking, Trusted Types setHtml
  lib/exchanges/          manifest + gate/mexc/binance/kucoin/bitget/htx/generic adapters
  lib/coininfo/           shared types/cache + one provider per exchange
  lib/coininfo.ts         full provider registry (only the full build imports it)
  lib/panel.ts            shadow-DOM panel (injected coin-info provider)
  lib/bybit.ts            Worker-hooked converted orderbook (Bybit canvas)
  lib/okx.ts              WebSocket-fed converted orderbook (OKX canvas)
  lib/lbank.ts            Worker-hooked converted orderbook (LBank canvas)
  lib/simple.ts           Indodax fee + 1% margin panel
  lib/site.ts             site detection, pair parsing, deposit/withdraw URLs
build.ts                  manifest-driven build: one userscript per exchange, the full script and the rate updater
scripts/
  bump.ts                 package.json bump + rebuild
  check-dist.ts           metadata / split / size verification
  live-check.mjs          real-page check over CDP (bun run live)
site/                     Astro Starlight docs + screenshots
test/
  format.test.ts          bun:test unit tests
  dom.test.mjs            serves fixtures, runs the built script in Chromium
  fixtures/*.html         gate/mexc live markup, tiny-price, adversarial, GM-stub pages
```

The DOM tests are the useful part: they assert exact converted strings for
different markup shapes (divs, tables, nested cells, headers with icons),
`0.000000123`-style prices, `K` suffixes, re-renders, GM storage and the rate
updater — all without touching the real exchanges.

For a fast edit loop on the real site, use the ScriptCat **VSCode extension**
(`scriptcat-vscode`): enable *Auto-connect to VSCode service* in the ScriptCat
dashboard → *Tools → Developer tools*, then run `scriptcat.autoTarget` in VSCode
so every save of a `*.user.js` file is pushed to the browser instantly. Point it
at `dist/tradecat-idr.user.js` (or run `bun run watch` and let it sync the dist
file).

---

## Known limitations

- Only USDT-quoted pairs are converted (the header must read `Price (USDT)`);
  Indodax pairs are quoted in rupiah and only get the fee/margin panel, and Mobee, Tokocrypto and Reku pairs only the deposit/withdraw panel.
- Rows must satisfy `price * amount ≈ total`, except where an adapter maps
  columns positionally. KuCoin's Total and HTX's Sum column are cumulative amounts, so their
  adapters derive the row value from `price × amount`; Binance is mapped by
  position too, because its Cumulative display mode changes the depth bars (and
  the expected IDR totals) without changing the Total cells.
- Bybit draws its spot orderbook on a `<canvas>`, so there are no cells to
  overlay. `lib/bybit.ts` wraps `Worker.prototype.onmessage` at document-start
  to capture Bybit's own `spot.ob_` frames (same trick as the reference
  `Bybit Price Interceptor`) and renders a twin of the native panel: same 316px
  width, tab header with the orange underline, 24px rows with the same level
  count as Bybit's canvas, gold IDR price/total values, white qty, matching
  depth bars, a mid-price row with the native direction arrow, and a fake B/S
  pressure bar at the bottom. It sits on the right of the native book by
  narrowing the chart and shifting the native book left, can be dragged
  anywhere (position is remembered), and the dock button snaps it back. If no
  worker frame arrives, it falls back to the public `/v5/market/orderbook`
  every 3 s.
- OKX also draws its spot orderbook on a `<canvas>` stack. `lib/okx.ts`
  subscribes to the public `books` channel (snapshot + incremental updates),
  keeps the book in memory and renders a 300px converted pane. The native book
  stays in place as the anchor; every left-column pane is narrowed, the native
  book slides left, and the converted pane is inserted on its **right**, before
  the trade form. A saved workspace that stacks the Buy/Sell form under the
  chart is narrowed too, so nothing is covered. Rows are 23px high and use the
  same count as OKX's canvas (8 per side at the default height), so the two
  books can be compared row for row. If the socket is blocked, it polls the
  public `/api/v5/market/books` endpoint instead.
- LBank also draws its orderbook on two `<canvas>` elements. `lib/lbank.ts`
  wraps `Worker.prototype.postMessage` at document-start and keeps the last
  `RENDER` payload for each side, so the converted panel uses LBank's own rows
  instead of a competing feed. The panel is inserted into the page's flex row as
  a sibling of the `order-book` block (the native block is pinned to its width,
  the chart shrinks), and its tabs, toolbar, 26px column header, 20px rows,
  53px mid-price row and 30px B/S bar follow the native geometry. If no worker
  message arrives, the public `api.lbkex.com/v2/depth.do` endpoint is polled.
- Indodax's finance page needs a login; logged out, the panel says so and only
  the price/1% margin are shown.
- MEXC's asset endpoints are behind bot protection from some networks; when they
  fail the panel shows `MEXC asset API unavailable · retry` and the Deposit /
  Withdraw buttons keep working.
- Deposit / withdraw URLs use the current origin (Binance/KuCoin/Bybit land on
  their generic wallet pages, since the coin is chosen inside the app):
  gate `/myaccount/{deposit,withdraw}/<COIN>`,
  mexc `/assets/{deposit,withdraw}/<COIN>`,
  KuCoin `/assets/coin` (deposit) and `/assets/withdraw` (withdraw),
  OKX `/balance/recharge` and `/balance/withdraw`,
  Bitget `/asset/deposit` and `/asset/withdraw`,
  LBank `/wallet/account/main/deposit/crypto/<coin>` and
  `/wallet/account/main/withdrawal/crypto/<coin>`,
  HTX `/<locale>/finance/{deposit,withdraw}/<coin>/` (404 without the locale),
  Mobee `/app/wallet?open=deposit` and `/app/wallet?open=withdraw`,
  Tokocrypto `/id/my/wallet/crypto/{deposit,withdrawal}/<COIN>`,
  Reku `/wallet` for both (its dialogs have no URL).
