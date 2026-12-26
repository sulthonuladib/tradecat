# Install guide

TradeCat has **one mandatory helper** and **one orderbook script per browser**:

1. Install the **USDT/IDR rate updater**.
2. Install either the **full script** (all exchanges) or **one per-exchange
   script**.

Do not install the full script and a per-exchange script together.

Docs site: <https://sulthonuladib.github.io/tradecat/>

---

## 1. Install ScriptCat

TradeCat is built for [ScriptCat](https://docs.scriptcat.org/). Tampermonkey and
Violentmonkey also work, but the background/crontab updater needs ScriptCat.

- Chrome / Edge / Brave:
  <https://chromewebstore.google.com/detail/scriptcat/ndcooeababalnlpkfedmmbbbgkljhpjf>
- Firefox: <https://addons.mozilla.org/firefox/addon/scriptcat/>
- Manual / other browsers: <https://docs.scriptcat.org/docs/use/>

## 2. Install the rate updater (mandatory)

[**TradeCat · USDT/IDR Rate Updater**](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-rate-updater.user.js)

It refreshes the shared USDT → IDR rate every 15 minutes (Indodax first, then
CoinGecko). Every orderbook script reads that one value.

Without it, TradeCat falls back to `idr.fallbackRate` (`18000`) and shows
**install rate updater** in the panel.

## 3. Choose one orderbook script

### Full script — all exchanges

[**TradeCat · IDR Orderbook**](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr.user.js)

### Or one per-exchange script

| Exchange | Install link | Mode |
| --- | --- | --- |
| Gate | [tradecat-idr-gate.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-gate.user.js) | DOM overlay |
| MEXC | [tradecat-idr-mexc.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-mexc.user.js) | DOM overlay |
| Binance | [tradecat-idr-binance.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-binance.user.js) | DOM overlay |
| KuCoin | [tradecat-idr-kucoin.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-kucoin.user.js) | DOM overlay |
| Bybit | [tradecat-idr-bybit.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-bybit.user.js) | canvas twin |
| OKX | [tradecat-idr-okx.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-okx.user.js) | canvas twin |
| Bitget | [tradecat-idr-bitget.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-bitget.user.js) | DOM overlay |
| LBank | [tradecat-idr-lbank.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-lbank.user.js) | canvas twin |
| HTX | [tradecat-idr-htx.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-htx.user.js) | DOM overlay |
| Indodax | [tradecat-idr-indodax.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-indodax.user.js) | simple HUD |
| Mobee | [tradecat-idr-mobee.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-mobee.user.js) | panel only |
| Tokocrypto | [tradecat-idr-tokocrypto.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-tokocrypto.user.js) | panel only |
| Reku | [tradecat-idr-reku.user.js](https://github.com/sulthonuladib/tradecat/releases/latest/download/tradecat-idr-reku.user.js) | panel only |

Each per-exchange script is a real code split: it contains only that exchange's
adapter, canvas hook and coin provider. The full script is the only bundle that
contains every exchange.

> **Never install both.** The full script and a per-exchange script on the same
> browser produce duplicate panels and duplicate orderbook decorations. Keep one
> full script, or exactly one per-exchange script.

## 4. Verify

1. Open a trade page, for example
   <https://www.gate.com/trade/BTC_USDT>.
2. Hard-refresh once so the script attaches at `document-start`.
3. You should see IDR prices beside the orderbook and a deposit/withdraw panel.
4. Run **TradeCat: debug orderbook** from the ScriptCat menu if nothing appears.

Canvas sites (Bybit, OKX, LBank) show a converted IDR orderbook twin beside the
native book. Indodax shows the compact fee + 1% margin HUD, and Mobee,
Tokocrypto and Reku only the deposit/withdraw panel.

## Updates

Each script has `@updateURL` / `@downloadURL` pointing at a stable GitHub
Release asset:

```
https://github.com/sulthonuladib/tradecat/releases/latest/download/<file>
```

ScriptCat offers an update when a new release changes `@version`. Asset names
stay the same across versions.

## Upgrading from 0.4.x

0.4.x scripts pointed at `raw.githubusercontent.com/.../main/dist/`. New
releases are GitHub Release assets, not committed `dist/` files. Existing 0.4.x
installs cannot auto-update. Remove the old script and install 0.5.0 once from
the links above; later updates then use the release URLs.

## Local build

```bash
git clone https://github.com/sulthonuladib/tradecat
cd tradecat
bun install
bun run build
bun run check:dist
```

`dist/` then contains the full script, thirteen per-exchange scripts and the
rate updater. Import the ones you need with ScriptCat's **Import from file**.

## Uninstall

Remove the orderbook script and, if you no longer want a shared rate, the rate
updater. All scripts share `@storageName tradecat`, so cached rates survive a
reinstall unless you clear the script's storage too.

## Troubleshooting

- **No IDR rows** — confirm the script is enabled for that exchange, hard-refresh,
  then run **TradeCat: debug orderbook**.
- **`install rate updater`** — install and run the updater, or set a manual rate
  with `TradeCat.setRate(18085)`.
- **`Log in to load network fees`** — Bybit and OKX gate fees behind a session;
  the orderbook and converted book keep working.
- **Duplicate panels** — uninstall the full script or the per-exchange script,
  not both.
- Full guide: <https://sulthonuladib.github.io/tradecat/troubleshooting/>
