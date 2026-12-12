// ==UserScript==
// @name         TradeCat · IDR Orderbook
// @namespace    https://github.com/sulthonuladib/tradecat
// @homepageURL  https://github.com/sulthonuladib/tradecat
// @supportURL   https://github.com/sulthonuladib/tradecat/issues
// @updateURL    https://raw.githubusercontent.com/sulthonuladib/tradecat/main/dist/tradecat-idr.user.js
// @downloadURL  https://raw.githubusercontent.com/sulthonuladib/tradecat/main/dist/tradecat-idr.user.js
// @version      0.4.23
// @description  IDR price beside every orderbook price, Total (USDT) replaced by IDR volume, plus deposit/withdraw status with chain details and quick Deposit/Withdraw buttons. Works on gate.com, mexc.fm, binance.com, kucoin.com, bybit.com, okx.com, bitget.com and lbank.com; Indodax gets a compact fee + 1% margin readout.
// @author       sulthonuladib
// @license      MIT
// @match        https://www.gate.com/trade/*
// @match        https://gate.com/trade/*
// @match        https://www.gate.io/trade/*
// @match        https://gate.io/trade/*
// @match        https://www.mexc.com/exchange/*
// @match        https://mexc.com/exchange/*
// @match        https://www.mexc.fm/exchange/*
// @match        https://mexc.fm/exchange/*
// @match        https://www.binance.com/trade/*
// @match        https://www.binance.com/*/trade/*
// @match        https://www.kucoin.com/trade/*
// @match        https://www.kucoin.com/*/trade/*
// @match        https://www.bybit.com/trade/spot/*
// @match        https://www.bybit.com/*/trade/spot/*
// @match        https://www.okx.com/trade-spot/*
// @match        https://www.okx.com/trade-margin/*
// @match        https://www.bitget.com/spot/*
// @match        https://www.bitget.com/*/spot/*
// @match        https://www.lbank.com/trade/*
// @match        https://www.lbank.com/*/trade/*
// @match        https://lbank.com/trade/*
// @match        https://www.lbank.info/trade/*
// @match        https://lbank.info/trade/*
// @match        https://www.lbkpro.net/trade/*
// @match        https://lbkpro.net/trade/*
// @match        https://www.lbk.pub/trade/*
// @match        https://lbk.pub/trade/*
// @match        https://indodax.com/market/*
// @match        https://indodax.com/trade/*
// @match        https://www.indodax.com/market/*
// @match        https://www.indodax.com/trade/*
// @run-at       document-start
// @noframes
// @storageName  tradecat
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @grant        GM_notification
// @connect      api.gateio.ws
// @connect      www.mexc.fm
// @connect      www.mexc.com
// @connect      api.mexc.com
// @connect      www.binance.com
// @connect      api.binance.com
// @connect      api.kucoin.com
// @connect      api.bybit.com
// @connect      api2.bybit.com
// @connect      www.okx.com
// @connect      api.bitget.com
// @connect      api.lbkex.com
// @connect      www.lbank.com
// @connect      indodax.com
// @connect      api.coingecko.com
// ==/UserScript==

/* ==UserConfig==
idr:
  fallbackRate:
    title: Fallback USDT → IDR rate
    description: Used only when no cached rate exists. Run the "TradeCat · USDT/IDR Rate Updater" script to keep a real rate in shared storage.
    type: number
    default: 18000
    min: 1
  priceFormat:
    title: IDR price format
    description: full = 1.407.000.000 · compact = 1,41 M
    type: select
    default: full
    values: [full, compact]
  volumeFormat:
    title: IDR volume format
    description: auto = full when it fits, compact when the number gets long
    type: select
    default: full
    values: [full, compact, auto]
  prefix:
    title: IDR prefix
    description: Text placed before converted numbers. Leave empty for plain numbers, or use "Rp".
    type: text
    default: ""
  priceColor:
    title: IDR price colour
    description: Colour of the IDR number next to the price. Leave empty to inherit the row colour (red/green).
    type: text
    default: "#ead05a"
  volumeColor:
    title: IDR volume colour
    description: Colour of the converted Total column. Defaults to the same gold as the price; leave empty to inherit the cell colour.
    type: text
    default: "#ead05a"
  fit:
    title: Shrink numbers that do not fit
    description: When the full IDR number is wider than the orderbook cell, switch to compact (1,44 M) instead of letting it get clipped. The full value stays in the tooltip.
    type: checkbox
    default: true
  showPrice:
    title: Show IDR next to the orderbook price
    type: checkbox
    default: true
  convertTotal:
    title: Replace "Total (USDT)" with IDR volume
    type: checkbox
    default: true
  ttlHours:
    title: Rate cache TTL (hours)
    description: How long a cached rate is considered fresh.
    type: number
    default: 6
    min: 1
  enableNetworkRate:
    title: Let this script fetch the rate itself
    description: Off by default - the rate updater script is meant to own that job.
    type: checkbox
    default: false
coin:
  panel:
    title: Show deposit / withdraw panel
    type: checkbox
    default: true
  showChains:
    title: Show per-chain status
    type: checkbox
    default: true
  position:
    title: Panel position
    type: select
    default: bottom-left
    values: [bottom-left, bottom-right, top-left, top-right]
==/UserConfig== */

(() => {
  // src/lib/site.ts
  var FORCED = [
    "gate",
    "mexc",
    "binance",
    "kucoin",
    "bybit",
    "okx",
    "bitget",
    "lbank",
    "indodax"
  ];
  function detectSite(host = location.hostname) {
    const forced = globalThis.__TRADECAT_SITE__;
    if (forced && FORCED.includes(forced))
      return forced;
    if (/(^|\.)gate\.(com|io)$/.test(host))
      return "gate";
    if (/(^|\.)mexc\.(com|fm)$/.test(host))
      return "mexc";
    if (/(^|\.)binance\.com$/.test(host))
      return "binance";
    if (/(^|\.)kucoin\.com$/.test(host))
      return "kucoin";
    if (/(^|\.)bybit\.com$/.test(host))
      return "bybit";
    if (/(^|\.)okx\.com$/.test(host))
      return "okx";
    if (/(^|\.)bitget\.com$/.test(host))
      return "bitget";
    if (/(^|\.)(lbank\.(com|info)|lbkpro\.net|lbk\.pub)$/.test(host))
      return "lbank";
    if (/(^|\.)indodax\.com$/.test(host))
      return "indodax";
    return "generic";
  }
  function isSimpleSite(site) {
    return site === "indodax";
  }
  function usesApiBook(site) {
    return site === "bybit" || site === "okx" || site === "lbank";
  }
  var QUOTES = ["USDT", "IDR", "BTC", "USDC", "BUSD", "ETH"];
  function currentPair(path = location.pathname) {
    const okx = path.match(/\/trade-(?:spot|margin)\/([A-Za-z0-9]{1,20})[_-]([A-Za-z0-9]{1,12})/i);
    if (okx?.[1] && okx[2]) {
      return { base: okx[1].toUpperCase(), quote: okx[2].toUpperCase() };
    }
    const bybit = path.match(/\/trade\/(?:spot|linear|inverse)\/([A-Za-z0-9]{1,16})\/([A-Za-z0-9]{1,12})/);
    if (bybit?.[1] && bybit[2]) {
      return { base: bybit[1].toUpperCase(), quote: bybit[2].toUpperCase() };
    }
    const match = path.match(/\/(?:trade|exchange|spot|market)\/([A-Za-z0-9]{1,16})[_-]([A-Za-z0-9]{1,12})/);
    if (match?.[1] && match[2]) {
      return { base: match[1].toUpperCase(), quote: match[2].toUpperCase() };
    }
    const compact = path.match(/\/(?:trade|market|spot)\/([A-Za-z0-9]{2,20})(?:\/index\.html)?\/?$/);
    const symbol = compact?.[1]?.toUpperCase();
    if (symbol && /^[A-Z0-9]+$/.test(symbol)) {
      for (const quote of QUOTES) {
        if (symbol.length > quote.length && symbol.endsWith(quote)) {
          return { base: symbol.slice(0, -quote.length), quote };
        }
      }
    }
    return null;
  }
  function origin(fallback) {
    return location.origin && location.origin !== "null" ? location.origin : fallback;
  }
  function depositUrl(site, coin) {
    const base = origin("https://www.gate.com");
    if (site === "gate")
      return `${base}/myaccount/deposit/${coin}`;
    if (site === "mexc")
      return `${base}/assets/deposit/${coin}`;
    if (site === "binance")
      return `${base}/my/wallet/deposit`;
    if (site === "kucoin")
      return `${base}/assets/coin`;
    if (site === "bybit")
      return `${base}/en/assets/deposit`;
    if (site === "okx")
      return `${base}/balance/recharge`;
    if (site === "bitget")
      return `${base}/asset/deposit`;
    if (site === "lbank")
      return `${base}/wallet/account/main/deposit/crypto/${encodeURIComponent(coin.toLowerCase())}`;
    return "";
  }
  function withdrawUrl(site, coin) {
    const base = origin("https://www.gate.com");
    if (site === "gate")
      return `${base}/myaccount/withdraw/${coin}`;
    if (site === "mexc")
      return `${base}/assets/withdraw/${coin}`;
    if (site === "binance")
      return `${base}/my/wallet/withdraw`;
    if (site === "kucoin")
      return `${base}/assets/withdraw`;
    if (site === "bybit")
      return `${base}/en/assets/withdraw`;
    if (site === "okx")
      return `${base}/balance/withdraw`;
    if (site === "bitget")
      return `${base}/asset/withdraw`;
    if (site === "lbank")
      return `${base}/wallet/account/main/withdrawal/crypto/${encodeURIComponent(coin.toLowerCase())}`;
    return "";
  }

  // src/lib/store.ts
  var LS_PREFIX = "tradecat:";
  function hasGM() {
    try {
      return typeof GM_getValue === "function" && typeof GM_setValue === "function";
    } catch {
      return false;
    }
  }
  function getStored(key, fallback) {
    try {
      if (hasGM()) {
        const value = GM_getValue(key, undefined);
        if (value !== undefined && value !== null)
          return value;
      }
    } catch {}
    try {
      const raw = localStorage.getItem(LS_PREFIX + key);
      if (raw !== null)
        return JSON.parse(raw);
    } catch {}
    return fallback;
  }
  function setStored(key, value) {
    try {
      if (hasGM())
        GM_setValue(key, value);
    } catch {}
    try {
      localStorage.setItem(LS_PREFIX + key, JSON.stringify(value));
    } catch {}
  }
  async function requestJson(url, timeoutMs = 12000) {
    const text = await requestText(url, timeoutMs);
    return JSON.parse(text);
  }
  async function requestText(url, timeoutMs = 12000) {
    if (hasGM() && typeof GM_xmlhttpRequest === "function") {
      return new Promise((resolve, reject) => {
        GM_xmlhttpRequest({
          method: "GET",
          url,
          timeout: timeoutMs,
          headers: { Accept: "application/json, text/plain, */*" },
          onload: (res) => {
            if (res.status >= 200 && res.status < 300)
              resolve(res.responseText);
            else
              reject(new Error(`HTTP ${res.status} for ${url}`));
          },
          onerror: () => reject(new Error(`network error for ${url}`)),
          ontimeout: () => reject(new Error(`timeout for ${url}`))
        });
      });
    }
    const controller = new AbortController;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal, credentials: "omit" });
      if (!res.ok)
        throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } finally {
      clearTimeout(timer);
    }
  }
  function log(...args) {
    try {
      console.log("%c[TradeCat]", "color:#22c55e;font-weight:bold", ...args);
    } catch {}
  }

  // src/lib/rate.ts
  var DEFAULT_USDT_IDR = 18000;
  var KEY_RATE = "idr.rate";
  var KEY_UPDATED_AT = "idr.updatedAt";
  var KEY_SOURCE = "idr.source";
  var RATE_SOURCES = [
    {
      id: "indodax",
      label: "Indodax USDT/IDR",
      url: "https://indodax.com/api/ticker/usdtidr",
      parse: (body) => numberOrNull(body?.ticker?.last)
    },
    {
      id: "coingecko",
      label: "CoinGecko tether/idr",
      url: "https://api.coingecko.com/api/v3/simple/price?ids=tether&vs_currencies=idr",
      parse: (body) => numberOrNull(body?.tether?.idr)
    }
  ];
  function numberOrNull(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  var snapshot = { rate: DEFAULT_USDT_IDR, updatedAt: 0, source: "constant" };
  var listeners = new Set;
  function readRateFromStorage() {
    const rate = Number(getStored(KEY_RATE, NaN));
    const updatedAt = Number(getStored(KEY_UPDATED_AT, 0)) || 0;
    const source = String(getStored(KEY_SOURCE, "") || "");
    if (Number.isFinite(rate) && rate > 0) {
      return { rate, updatedAt, source: source || "storage" };
    }
    return { rate: DEFAULT_USDT_IDR, updatedAt: 0, source: "constant" };
  }
  function currentRate() {
    return snapshot;
  }
  function rateValue() {
    return snapshot.rate;
  }
  function onRateChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }
  function publish(next) {
    const changed = next.rate !== snapshot.rate || next.updatedAt !== snapshot.updatedAt;
    snapshot = next;
    if (changed)
      listeners.forEach((cb) => cb(next));
  }
  function saveRate(rate, source = "manual") {
    const next = { rate, updatedAt: Date.now(), source };
    setStored(KEY_RATE, rate);
    setStored(KEY_UPDATED_AT, next.updatedAt);
    setStored(KEY_SOURCE, source);
    publish(next);
    return next;
  }
  function syncRateFromStorage() {
    const next = readRateFromStorage();
    if (next.rate !== snapshot.rate)
      publish(next);
    return snapshot;
  }
  async function getUsdtIdrRate(options = {}) {
    const ttlMs = Math.max(1, options.ttlHours ?? 6) * 3600000;
    const cached = readRateFromStorage();
    if (cached.updatedAt && Date.now() - cached.updatedAt < ttlMs) {
      publish(cached);
      return cached;
    }
    if (options.enableNetwork) {
      for (const source of RATE_SOURCES) {
        try {
          const body = await requestJson(source.url);
          const rate = source.parse(body);
          if (rate) {
            const saved = saveRate(rate, source.id);
            log(`rate ${rate} from ${source.label}`);
            return saved;
          }
        } catch (error) {
          log(`rate source ${source.id} failed`, error);
        }
      }
    }
    if (cached.rate > 0 && cached.source !== "constant") {
      publish(cached);
      return cached;
    }
    const fallback = options.fallbackRate && options.fallbackRate > 0 ? options.fallbackRate : DEFAULT_USDT_IDR;
    publish({ rate: fallback, updatedAt: cached.updatedAt, source: cached.source === "constant" ? "constant" : cached.source });
    return snapshot;
  }
  function initRate() {
    publish(readRateFromStorage());
    return snapshot;
  }

  // src/lib/dom.ts
  var INJECTED = "tc-injected";
  var PRICE_IDR = "tc-idr-price";
  var SKIP_TAGS = new Set([
    "SCRIPT",
    "STYLE",
    "NOSCRIPT",
    "CANVAS",
    "INPUT",
    "TEXTAREA",
    "SELECT",
    "OPTION",
    "svg",
    "path",
    "TEMPLATE"
  ]);
  function cleanText(el) {
    const raw = el.textContent;
    if (!raw)
      return "";
    if (!el.querySelector("." + INJECTED))
      return raw.trim();
    let out = "";
    const visit = (node) => {
      node.childNodes.forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) {
          out += child.textContent ?? "";
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          const childEl = child;
          if (!childEl.classList.contains(INJECTED))
            visit(childEl);
        }
      });
    };
    visit(el);
    return out.trim();
  }
  var rendered = new WeakMap;
  function siteText(el) {
    const current = cleanText(el);
    const previous = rendered.get(el);
    if (previous !== undefined && previous === current) {
      const original = el.dataset["tcOrig"];
      if (original !== undefined)
        return original;
    }
    return current;
  }
  function isVisible(el) {
    if (el.hidden)
      return false;
    if (el.getAttribute("aria-hidden") === "true")
      return false;
    const candidate = el;
    if (typeof candidate.checkVisibility === "function") {
      try {
        return candidate.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true });
      } catch {}
    }
    return el.offsetWidth > 0 || el.offsetHeight > 0 || el.getClientRects().length > 0;
  }
  function ownText(el) {
    let out = "";
    el.childNodes.forEach((node) => {
      if (node.nodeType === Node.TEXT_NODE)
        out += node.textContent ?? "";
    });
    return out.replace(/\s+/g, " ").trim();
  }
  function walkLeaves(root, out, maxLeaves = 1200, maxNodes = 20000) {
    let visited = 0;
    const filter = {
      acceptNode(node) {
        const el = node;
        visited += 1;
        if (visited > maxNodes || out.length >= maxLeaves)
          return NodeFilter.FILTER_REJECT;
        if (SKIP_TAGS.has(el.tagName))
          return NodeFilter.FILTER_REJECT;
        if (el.classList.contains(INJECTED))
          return NodeFilter.FILTER_REJECT;
        const text = ownText(el);
        if (text && text.length <= 32) {
          out.push(el);
          return out.length >= maxLeaves ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
        }
        return NodeFilter.FILTER_SKIP;
      }
    };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, filter);
    walker.nextNode();
  }
  function cellOf(leaf, row) {
    let node = leaf;
    while (node.parentElement && node.parentElement !== row)
      node = node.parentElement;
    return node;
  }

  // src/lib/format.ts
  var UNIT = {
    k: 1000,
    m: 1e6,
    b: 1e9,
    t: 1000000000000,
    "万": 1e4,
    "亿": 1e8
  };
  var SEP_SPACE = /[\s\u00a0\u202f\u2009\u2007\u2008]/g;
  var SUBSCRIPT_DIGITS = {
    "₀": "0",
    "₁": "1",
    "₂": "2",
    "₃": "3",
    "₄": "4",
    "₅": "5",
    "₆": "6",
    "₇": "7",
    "₈": "8",
    "₉": "9"
  };
  function expandCollapsed(input) {
    return input.replace(/\{(\d{1,3})\}|([₀-₉]+)/g, (match, braces, subs) => {
      const subscript = subs ? Number([...subs].map((char) => SUBSCRIPT_DIGITS[char] ?? "").join("")) : NaN;
      const count = braces ? Number(braces) : subscript;
      if (!Number.isFinite(count) || count < 1)
        return match;
      return "0".repeat(Math.min(24, count - 1));
    });
  }
  function parseNumber(input) {
    return parseNumberInfo(input)?.value ?? null;
  }
  function parseNumberInfo(input) {
    if (typeof input === "number") {
      return Number.isFinite(input) ? { value: input, step: 0 } : null;
    }
    if (input == null)
      return null;
    let s = String(input).replace(SEP_SPACE, "");
    s = s.replace(/[^0-9.,+\-A-Za-z万亿{}₀-₉]/g, "");
    if (!s)
      return null;
    if (s.includes(".") && (s.includes("{") || /[₀-₉]/.test(s))) {
      s = expandCollapsed(s);
    }
    let mult = 1;
    const unitMatch = s.match(/([0-9.,])([kKmMbBtT万亿])$/);
    const unitKey = unitMatch?.[2];
    if (unitKey) {
      mult = UNIT[unitKey.toLowerCase()] ?? UNIT[unitKey] ?? 1;
      s = s.slice(0, -1);
    }
    s = s.replace(/[A-Za-z万亿{}₀-₉]/g, "");
    const negative = /^-/.test(s);
    s = s.replace(/[+\-]/g, "");
    if (!s || !/\d/.test(s))
      return null;
    const dots = (s.match(/\./g) || []).length;
    const commas = (s.match(/,/g) || []).length;
    let norm;
    if (dots > 0 && commas > 0) {
      norm = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(/,/g, ".") : s.replace(/,/g, "");
    } else if (dots > 1) {
      norm = s.replace(/\./g, "");
    } else if (commas > 1) {
      norm = s.replace(/,/g, "");
    } else if (dots === 1) {
      norm = s;
    } else if (commas === 1) {
      const [intPart = "", fracPart = ""] = s.split(",");
      const looksLikeThousands = intPart !== "0" && /^\d{1,3}$/.test(intPart) && fracPart.length === 3;
      norm = looksLikeThousands ? intPart + fracPart : s.replace(",", ".");
    } else {
      norm = s;
    }
    const n = Number(norm);
    if (!Number.isFinite(n))
      return null;
    const decimals = norm.includes(".") ? (norm.split(".")[1] ?? "").length : 0;
    const step = Math.pow(10, -decimals) * mult;
    return { value: negative ? -n * mult : n * mult, step };
  }
  var idNum = (value, options) => {
    try {
      return value.toLocaleString("id-ID", options);
    } catch {
      return String(value);
    }
  };
  var COMPACT_UNITS = [
    [1000000000000, " T"],
    [1e9, " M"],
    [1e6, " jt"],
    [1000, " rb"]
  ];
  function formatCompactIdr(value, digits = 2) {
    const abs = Math.abs(value);
    const maximumFractionDigits = Math.max(0, Math.min(8, digits));
    for (const [divisor, suffix] of COMPACT_UNITS) {
      if (abs >= divisor)
        return idNum(value / divisor, { maximumFractionDigits }) + suffix;
    }
    return idNum(value, { maximumFractionDigits });
  }
  function formatIdr(value, options = {}) {
    if (!Number.isFinite(value))
      return "";
    const prefix = options.prefix ?? "";
    const mode = options.mode ?? "full";
    const abs = Math.abs(value);
    if (abs === 0)
      return `${prefix}0`;
    if (mode === "full" && options.precision === "price" && abs >= 1) {
      const digits = abs < 10 ? 3 : 2;
      return prefix + idNum(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
    }
    if (abs < 1) {
      if (mode === "compact") {
        const decimals = Math.min(12, Math.max(2, 1 - Math.floor(Math.log10(abs))));
        return prefix + idNum(value, { maximumFractionDigits: decimals });
      }
      const decimals = Math.min(12, Math.max(2, Math.ceil(-Math.log10(abs)) + 4));
      return prefix + idNum(value, { minimumFractionDigits: 0, maximumFractionDigits: decimals });
    }
    if (abs < 1000) {
      return prefix + idNum(value, { maximumFractionDigits: options.decimals ?? 2 });
    }
    const fraction = options.decimals ?? 0;
    const full = prefix + idNum(value, {
      minimumFractionDigits: fraction,
      maximumFractionDigits: fraction
    });
    if (mode === "compact")
      return prefix + formatCompactIdr(value, options.compactDecimals ?? 2);
    if (mode === "auto") {
      const limit = options.maxFullLength ?? 13;
      return full.length <= limit ? full : prefix + formatCompactIdr(value);
    }
    return full;
  }

  // src/lib/detect.ts
  var MAX_ROW_NUMBERS = 8;
  function leavesOf(el, limit = 10) {
    const els = [];
    walkLeaves(el, els, 32, 800);
    const out = [];
    for (const node of els) {
      if (out.length >= limit)
        break;
      if (!isVisible(node))
        continue;
      const text = siteText(node);
      const info = parseNumberInfo(text);
      if (!info || !(info.value > 0))
        continue;
      out.push({ el: node, text, value: info.value, step: info.step });
    }
    return out;
  }
  function matches(price, amount, total) {
    const tolerance = Math.max(total.value * 0.02, total.step * 1.05, price.value * amount.step * 1.05) + 0.000000000001;
    return Math.abs(price.value * amount.value - total.value) <= tolerance;
  }
  function findTriple(leaves) {
    const count = Math.min(leaves.length, MAX_ROW_NUMBERS + 2);
    let best = null;
    for (let i = 0;i < count; i += 1) {
      const price = leaves[i];
      if (!price)
        continue;
      for (let j = i + 1;j < count; j += 1) {
        const amount = leaves[j];
        if (!amount)
          continue;
        for (let k = j + 1;k < count; k += 1) {
          const total = leaves[k];
          if (!total)
            continue;
          if (!matches(price, amount, total))
            continue;
          const candidate = { price, amount, total, key: `${i},${j},${k}`, span: k - i };
          if (!best || candidate.span < best.span || candidate.span === best.span && candidate.key < best.key) {
            best = candidate;
          }
        }
      }
    }
    return best;
  }
  function toOrderRow(row, triple) {
    return {
      row,
      price: triple.price,
      amount: triple.amount,
      total: triple.total,
      priceCell: cellOf(triple.price.el, row),
      amountCell: cellOf(triple.amount.el, row),
      totalCell: cellOf(triple.total.el, row),
      key: triple.key
    };
  }
  function refreshRow(row) {
    if (!row.row.isConnected)
      return null;
    const leaves = leavesOf(row.row, MAX_ROW_NUMBERS + 2);
    const [priceIndex = 0, amountIndex = 1, totalIndex = 2] = row.key.split(",").map(Number);
    const price = leaves[priceIndex];
    const amount = leaves[amountIndex];
    const total = leaves[totalIndex];
    if (price && amount && total) {
      const fresh = toOrderRow(row.row, {
        price,
        amount,
        total,
        key: row.key,
        span: totalIndex - priceIndex
      });
      if (row.deriveTotal)
        fresh.totalValue = price.value * amount.value;
      if (row.cumulative)
        fresh.cumulative = row.cumulative;
      return fresh;
    }
    return rowTriple(row.row);
  }
  function rowTriple(row) {
    const leaves = leavesOf(row, MAX_ROW_NUMBERS + 2);
    if (leaves.length < 3)
      return null;
    const triple = findTriple(leaves);
    return triple ? toOrderRow(row, triple) : null;
  }
  function dominantKey(rows) {
    const votes = new Map;
    for (const row of rows)
      votes.set(row.key, (votes.get(row.key) ?? 0) + 1);
    let best = null;
    let bestCount = 0;
    for (const [key, count] of votes) {
      if (count > bestCount) {
        best = key;
        bestCount = count;
      }
    }
    return best;
  }
  function detectRowGroups(scope, options = {}) {
    const minRows = options.minRows ?? 2;
    const leaves = [];
    const els = [];
    walkLeaves(scope, els, options.maxLeaves ?? 1500, options.maxNodes ?? 20000);
    for (const el of els) {
      if (!isVisible(el))
        continue;
      const info = parseNumberInfo(siteText(el));
      if (!info || !(info.value > 0))
        continue;
      leaves.push({ el, text: siteText(el), value: info.value, step: info.step });
    }
    if (leaves.length < 3)
      return [];
    const buckets = new Map;
    for (const leaf of leaves) {
      let node = leaf.el.parentElement;
      for (let depth = 0;node && depth < 10; depth += 1, node = node.parentElement) {
        const bucket = buckets.get(node);
        if (bucket)
          bucket.push(leaf);
        else
          buckets.set(node, [leaf]);
      }
    }
    const groups = [];
    for (const [parent, numbers] of buckets) {
      if (numbers.length < minRows * 2)
        continue;
      const kids = Array.from(parent.children).filter((kid) => kid instanceof HTMLElement && !kid.classList.contains(INJECTED));
      if (kids.length < minRows || kids.length > 96)
        continue;
      const numbered = [];
      let tooMany = false;
      for (const kid of kids) {
        const own = numbers.filter((leaf) => kid.contains(leaf.el));
        if (own.length === 0)
          continue;
        if (own.length > MAX_ROW_NUMBERS) {
          tooMany = true;
          break;
        }
        if (own.length < 2)
          continue;
        numbered.push({ kid, own, triple: findTriple(own) });
      }
      if (tooMany)
        continue;
      if (numbered.length / kids.length < 0.6)
        continue;
      const candidates = numbered.filter((entry) => entry.triple !== null).map((entry) => toOrderRow(entry.kid, entry.triple));
      if (candidates.length < minRows)
        continue;
      const key = dominantKey(candidates);
      if (!key)
        continue;
      const [priceIndex, amountIndex, totalIndex] = key.split(",").map(Number);
      const rows = [];
      for (const entry of numbered) {
        if (entry.triple && entry.triple.key === key) {
          rows.push(toOrderRow(entry.kid, entry.triple));
          continue;
        }
        const price = entry.own[priceIndex ?? 0];
        const amount = entry.own[amountIndex ?? 1];
        const total = entry.own[totalIndex ?? 2];
        if (!price || !amount || !total)
          continue;
        rows.push(toOrderRow(entry.kid, {
          price,
          amount,
          total,
          key,
          span: (totalIndex ?? 2) - (priceIndex ?? 0)
        }));
      }
      if (rows.length < minRows)
        continue;
      groups.push({ parent, rows });
    }
    return groups;
  }
  function related(a, b) {
    if (a === b)
      return true;
    let node = a;
    for (let depth = 0;node && depth < 4; depth += 1, node = node.parentElement) {
      if (node === b || node.contains(b))
        return true;
    }
    node = b;
    for (let depth = 0;node && depth < 4; depth += 1, node = node.parentElement) {
      if (node === a || node.contains(a))
        return true;
    }
    return false;
  }
  function chooseRows(groups) {
    if (groups.length === 0)
      return [];
    const ranked = [...groups].sort((a, b) => b.rows.length - a.rows.length);
    const anchor = ranked[0];
    if (!anchor)
      return [];
    const minimum = Math.max(2, Math.floor(anchor.rows.length * 0.4));
    const rows = [];
    const seen = new Set;
    const chosen = [];
    const overlaps = (el) => {
      for (const existing of chosen) {
        if (existing.contains(el) || el.contains(existing))
          return true;
      }
      return false;
    };
    for (const group of ranked) {
      if (group !== anchor && (group.rows.length < minimum || !related(group.parent, anchor.parent)))
        continue;
      for (const row of group.rows) {
        if (seen.has(row.row) || overlaps(row.row))
          continue;
        seen.add(row.row);
        chosen.push(row.row);
        rows.push(row);
      }
    }
    return rows;
  }
  function detectRows(scope, minRows = 2) {
    return chooseRows(detectRowGroups(scope, { minRows }));
  }

  // src/lib/exchanges/scan.ts
  function queryAll(doc, selector) {
    try {
      return Array.from(doc.querySelectorAll(selector));
    } catch {
      return [];
    }
  }
  function rowsFromElements(doc, selectors) {
    for (const selector of selectors) {
      const rows = [];
      for (const item of queryAll(doc, selector)) {
        if (item === doc.body || item === doc.documentElement)
          continue;
        const row = rowTriple(item);
        if (row)
          rows.push(row);
      }
      if (rows.length >= 2)
        return rows;
    }
    return [];
  }
  function rowsFromScopes(doc, selectors, minRows) {
    const rows = [];
    const seen = new Set;
    for (const selector of selectors) {
      for (const scope of queryAll(doc, selector)) {
        if (scope === doc.body || scope === doc.documentElement)
          continue;
        const found = chooseRows(detectRowGroups(scope, { minRows, maxNodes: 15000 }));
        for (const row of found) {
          if (seen.has(row.row))
            continue;
          seen.add(row.row);
          rows.push(row);
        }
      }
    }
    return rows;
  }
  function rowsByPosition(doc, selectors) {
    for (const selector of selectors) {
      const rows = [];
      const seen = new Set;
      for (const item of queryAll(doc, selector)) {
        if (seen.has(item) || item === doc.body || item === doc.documentElement)
          continue;
        const leaves = leavesOf(item, 6);
        const price = leaves[0];
        const amount = leaves[1];
        const total = leaves[2];
        if (!price || !amount || !total || !(price.value > 0) || !(amount.value > 0))
          continue;
        seen.add(item);
        rows.push({
          row: item,
          price,
          amount,
          total,
          priceCell: cellOf(price.el, item),
          amountCell: cellOf(amount.el, item),
          totalCell: cellOf(total.el, item),
          key: "0,1,2",
          deriveTotal: true,
          totalValue: price.value * amount.value
        });
      }
      if (rows.length >= 2)
        return rows;
    }
    return null;
  }
  function locateRows(doc, hints) {
    const minRows = hints.minRows ?? 2;
    const byRow = rowsFromElements(doc, hints.rows ?? []);
    if (byRow.length > 0)
      return byRow;
    const byScope = rowsFromScopes(doc, hints.scopes ?? [], minRows);
    return byScope.length > 0 ? byScope : null;
  }

  // src/lib/exchanges/binance.ts
  var ROW_SELECTORS = [
    '[class*="orderbook" i] [class*="row-content" i]',
    '[class*="progress-container" i] > [class*="row-content" i]',
    '[class*="row-content" i]',
    '[class*="orderbook-row" i]',
    '[class*="orderbook-item" i]'
  ];
  var SCOPE_SELECTORS = [
    '[class*="tradew-ob-container" i]',
    '[class*="orderbook-list" i]',
    '[class*="orderbook" i]'
  ];
  var VISUAL_KEY = "trd-orderbook-visual";
  function cumulativeMode() {
    try {
      const raw = localStorage.getItem(VISUAL_KEY);
      if (!raw)
        return false;
      return JSON.parse(raw) === "cumulative";
    } catch {
      return false;
    }
  }
  function markCumulative(rows) {
    if (!rows.length || !cumulativeMode())
      return;
    const sides = new Map;
    for (const row of rows) {
      let side = "";
      try {
        const holder = row.row.closest('[class*="orderbook-ask" i], [class*="orderbook-bid" i]');
        const cls = holder?.className ?? "";
        if (/ask/i.test(cls))
          side = "ask";
        else if (/bid/i.test(cls))
          side = "bid";
      } catch {}
      if (!side)
        continue;
      const list = sides.get(side) ?? [];
      list.push(row);
      sides.set(side, list);
    }
    for (const [side, list] of sides) {
      const count = list.length;
      list.forEach((row, index) => {
        row.cumulative = { group: side, index: side === "ask" ? count - 1 - index : index };
      });
    }
  }
  var binanceAdapter = {
    id: "binance",
    cacheMs: 300,
    locate(doc) {
      const rows = locateRows(doc, { rows: ROW_SELECTORS, scopes: SCOPE_SELECTORS });
      if (rows)
        markCumulative(rows);
      return rows;
    }
  };

  // src/lib/exchanges/bitget.ts
  var ROW_SELECTORS2 = [
    '[class*="orderbook" i] ul',
    '[class*="order-book" i] ul',
    '[class*="depth" i] ul',
    '[data-testid*="orderbook" i] ul',
    "ul"
  ];
  var SCOPE_SELECTORS2 = [
    '[class*="orderbook" i]',
    '[class*="order-book" i]',
    '[class*="depth" i]'
  ];
  var bitgetAdapter = {
    id: "bitget",
    cacheMs: 300,
    locate(doc) {
      const hinted = locateRows(doc, { rows: ROW_SELECTORS2, scopes: SCOPE_SELECTORS2 });
      if (hinted && hinted.length > 0)
        return hinted;
      const header = Array.from(doc.querySelectorAll("*")).find((el) => el.children.length === 0 && /^order book$/i.test((el.textContent ?? "").trim()));
      const scope = header?.closest('[class*="react-grid-item" i]') ?? header?.parentElement ?? null;
      if (scope) {
        const rows = detectRows(scope, 2);
        if (rows.length > 0)
          return rows;
      }
      const rows = detectRows(doc.body, 2);
      return rows.length > 0 ? rows : null;
    }
  };

  // src/lib/exchanges/gate.ts
  var SCOPES = [
    '[id*="market-list" i]',
    '[class*="orderbook" i]',
    '[class*="order-book" i]',
    '[class*="order_book" i]',
    '[class*="entrust" i]',
    '[class*="trade-grid" i]',
    '[id*="orderbook" i]'
  ];
  function rowsIn(scope, minRows) {
    return chooseRows(detectRowGroups(scope, { minRows, maxNodes: 12000 }));
  }
  var gateAdapter = {
    id: "gate",
    cacheMs: 500,
    locate(doc) {
      let single = null;
      for (const selector of SCOPES) {
        let nodes;
        try {
          nodes = doc.querySelectorAll(selector);
        } catch {
          continue;
        }
        for (const scope of nodes) {
          if (scope === doc.body || scope === doc.documentElement)
            continue;
          const rows = rowsIn(scope, 2);
          if (rows.length >= 2)
            return rows;
          if (!single && rows.length === 1)
            single = rows;
        }
      }
      if (single)
        return single;
      return rowsIn(doc.body, 2);
    }
  };

  // src/lib/exchanges/generic.ts
  var genericAdapter = {
    id: "generic",
    cacheMs: 800,
    locate(doc) {
      const scope = doc.body;
      if (!scope)
        return null;
      const rows = chooseRows(detectRowGroups(scope, { minRows: 3, maxNodes: 25000, maxLeaves: 2000 }));
      return rows.length ? rows : null;
    }
  };

  // src/lib/exchanges/kucoin.ts
  var ROW_SELECTORS3 = [
    '[class*="ReactVirtualized__Grid__innerScrollContainer" i] > div',
    '[class*="orderbook-row" i]',
    '[class*="orderbook-item" i]',
    '[class*="orderBookItem" i]'
  ];
  var SCOPE_SELECTORS3 = [
    '[class*="orderbook-content" i]',
    '[class*="order-book" i]',
    '[class*="orderbook" i]'
  ];
  var kucoinAdapter = {
    id: "kucoin",
    cacheMs: 300,
    locate(doc) {
      const positional = rowsByPosition(doc, ROW_SELECTORS3);
      if (positional)
        return positional;
      return locateRows(doc, { rows: [], scopes: SCOPE_SELECTORS3 });
    }
  };

  // src/lib/exchanges/mexc.ts
  var ITEM_SELECTORS = [
    '[class*="orderbookItem" i]',
    '[class*="orderbook-item" i]',
    '[class*="orderBookItem" i]'
  ];
  var BOX_SELECTORS = [
    '[class*="asksBox" i]',
    '[class*="bidsBox" i]',
    '[class*="asks" i]',
    '[class*="bids" i]'
  ];
  function locateItems(doc) {
    for (const selector of ITEM_SELECTORS) {
      let items;
      try {
        items = doc.querySelectorAll(selector);
      } catch {
        continue;
      }
      if (items.length === 0)
        continue;
      const rows = [];
      for (const item of items) {
        const row = rowTriple(item);
        if (row)
          rows.push(row);
      }
      if (rows.length > 0)
        return rows;
    }
    return [];
  }
  function locateBoxes(doc) {
    const groups = [];
    for (const selector of BOX_SELECTORS) {
      let boxes;
      try {
        boxes = doc.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const box of boxes) {
        for (const group of detectRowGroups(box, { minRows: 2, maxNodes: 3000 }))
          groups.push(group);
      }
    }
    return chooseRows(groups);
  }
  var mexcAdapter = {
    id: "mexc",
    cacheMs: 300,
    locate(doc) {
      const items = locateItems(doc);
      if (items.length > 0)
        return items;
      const boxes = locateBoxes(doc);
      if (boxes.length > 0)
        return boxes;
      const rows = detectRows(doc.body, 2);
      return rows.length > 0 ? rows : null;
    }
  };

  // src/lib/exchanges/index.ts
  var ADAPTERS = {
    gate: gateAdapter,
    mexc: mexcAdapter,
    binance: binanceAdapter,
    kucoin: kucoinAdapter,
    bitget: bitgetAdapter,
    generic: genericAdapter
  };
  function adapterFor(site = detectSite()) {
    return ADAPTERS[site] ?? genericAdapter;
  }

  // src/lib/orderbook.ts
  var COLOR_RE = /^(#[0-9a-f]{3,8}|[a-z]{3,24}|rgba?\([\d.,%\s/]+\)|hsla?\([\d.,%\s/]+\))$/i;
  function sanitizeColor(value) {
    if (!value)
      return "";
    const candidate = String(value).trim();
    return COLOR_RE.test(candidate) ? candidate : "";
  }
  var LAYER = "tc-idr-layer";
  var VOLUME_IDR = "tc-idr-volume";
  var BADGE_BASE_STYLE = [
    "position:absolute",
    "font-weight:400",
    "white-space:nowrap",
    "letter-spacing:0",
    "display:inline-block",
    "pointer-events:none",
    "user-select:none",
    "font-variant-numeric:tabular-nums",
    "z-index:1"
  ];
  var VOLUME_CSS = [
    "[data-tc-total],[data-tc-total] *{color:transparent!important}",
    '[data-tc-host] [class*="totalText"]{color:transparent!important}',
    '[data-tc-host] [class*="__amount"] span{color:transparent!important}'
  ].join(`
`);
  var LAYER_STYLE = [
    "position:absolute",
    "left:0",
    "top:0",
    "width:0",
    "height:0",
    "overflow:visible",
    "pointer-events:none",
    "z-index:1"
  ].join(";");
  var metricsCache = new WeakMap;
  var METRICS_TTL = 1500;
  var widthEpoch = 0;
  if (typeof window !== "undefined") {
    window.addEventListener("resize", () => {
      widthEpoch += 1;
    }, { passive: true });
  }
  var canvasCtx;
  function measureText(text, font) {
    if (!text)
      return 0;
    if (canvasCtx === undefined) {
      try {
        canvasCtx = document.createElement("canvas").getContext("2d");
      } catch {
        canvasCtx = null;
      }
    }
    if (!canvasCtx)
      return text.length * 7;
    canvasCtx.font = font;
    return canvasCtx.measureText(text).width;
  }
  function metricsFor(cell) {
    const now = Date.now();
    const cached = metricsCache.get(cell);
    if (cached && cached.epoch === widthEpoch && now - cached.at < METRICS_TTL)
      return cached;
    let style;
    try {
      style = getComputedStyle(cell);
    } catch {
      return null;
    }
    const fontPx = parseFloat(style.fontSize) || 12;
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const contentWidth = cell.clientWidth - padding;
    if (!(contentWidth > 0))
      return null;
    const metrics = {
      contentWidth,
      paddingLeft: parseFloat(style.paddingLeft) || 0,
      paddingRight: parseFloat(style.paddingRight) || 0,
      fontPx,
      weight: style.fontWeight || "400",
      family: style.fontFamily || "sans-serif",
      color: style.color || "inherit",
      position: style.position || "static",
      epoch: widthEpoch,
      at: now
    };
    metricsCache.set(cell, metrics);
    return metrics;
  }
  function fontFor(metrics, em) {
    return `${metrics.weight} ${Math.max(8, metrics.fontPx * em).toFixed(2)}px ${metrics.family}`;
  }
  var textWidthCache = new WeakMap;
  function elementTextWidth(el, text, fallbackFont) {
    const cached = textWidthCache.get(el);
    if (cached && cached.text === text)
      return cached.width;
    let width = 0;
    for (const node of el.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE)
        continue;
      if (!(node.textContent ?? "").trim())
        continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      width += range.getBoundingClientRect().width;
    }
    if (!width)
      width = measureText(text, fallbackFont);
    textWidthCache.set(el, { text, width });
    return width;
  }
  function choosePriceText(full, compact, available, priceMetrics, fit) {
    const tight = compact.replace(/\s+/g, "");
    if (!fit || !priceMetrics)
      return { text: full, fontEm: 1 };
    const tiers = [
      { text: full, em: 1 },
      { text: compact, em: 1 },
      { text: tight, em: 1 },
      { text: tight, em: 0.85 }
    ];
    const SAFETY = 4;
    for (const tier of tiers) {
      const width = measureText(tier.text, fontFor(priceMetrics, tier.em)) + SAFETY;
      if (width <= available)
        return { text: tier.text, fontEm: tier.em };
    }
    const last = tiers[tiers.length - 1];
    return { text: last?.text ?? tight, fontEm: last?.em ?? 0.85 };
  }
  function chooseVolumeText(full, compact, metrics, fit) {
    if (!fit || !metrics)
      return full;
    const font = fontFor(metrics, 1);
    const available = metrics.contentWidth - 2;
    if (measureText(full, font) <= available)
      return full;
    if (measureText(compact, font) <= available)
      return compact;
    return compact.replace(/\s+/g, "");
  }
  var overlays = new Map;
  var layers = new Set;
  var markedHosts = new Set;
  var hostPositions = new WeakSet;
  var volumeStyle = null;
  function ensureVolumeCss() {
    if (volumeStyle && volumeStyle.isConnected)
      return;
    volumeStyle = document.createElement("style");
    volumeStyle.className = INJECTED;
    volumeStyle.textContent = VOLUME_CSS;
    (document.head ?? document.documentElement).appendChild(volumeStyle);
  }
  function markHost(host) {
    if (!hostPositions.has(host)) {
      hostPositions.add(host);
      try {
        if (getComputedStyle(host).position === "static")
          host.style.position = "relative";
      } catch {}
    }
    if (host.getAttribute("data-tc-host") !== "1")
      host.setAttribute("data-tc-host", "1");
    markedHosts.add(host);
  }
  function layerFor(host) {
    const existing = host.querySelector(":scope > ." + LAYER);
    if (existing)
      return existing;
    const layer = document.createElement("div");
    layer.className = `${INJECTED} ${LAYER}`;
    layer.setAttribute("aria-hidden", "true");
    layer.setAttribute("style", LAYER_STYLE);
    host.appendChild(layer);
    layers.add(layer);
    if (!hostPositions.has(host)) {
      hostPositions.add(host);
      try {
        if (getComputedStyle(host).position === "static")
          host.style.position = "relative";
      } catch {}
    }
    return layer;
  }
  function detach(entry, kind) {
    if (kind !== "volume") {
      entry.price?.remove();
      entry.price = null;
    }
    if (kind !== "price") {
      entry.volume?.remove();
      entry.volume = null;
      if (entry.totalCell) {
        entry.totalCell.removeAttribute("data-tc-total");
        entry.totalCell = null;
      }
    }
  }
  function overlayFor(rowEl, host) {
    let entry = overlays.get(rowEl);
    if (entry && entry.host !== host) {
      detach(entry);
      entry = undefined;
    }
    if (!entry) {
      entry = { host, layer: layerFor(host), price: null, volume: null, totalCell: null };
      overlays.set(rowEl, entry);
    }
    return entry;
  }
  function makeBadge(entry, kind) {
    const existing = kind === "price" ? entry.price : entry.volume;
    if (existing && existing.isConnected)
      return existing;
    const badge = document.createElement("span");
    badge.className = `${INJECTED} ${kind === "price" ? PRICE_IDR : VOLUME_IDR}`;
    badge.setAttribute("aria-hidden", "true");
    entry.layer.appendChild(badge);
    if (kind === "price")
      entry.price = badge;
    else
      entry.volume = badge;
    return badge;
  }
  function cleanupOverlays(keep, keepPrice, keepVolume) {
    for (const [rowEl, entry] of overlays) {
      if (!keep.has(rowEl) || !rowEl.isConnected) {
        detach(entry);
        overlays.delete(rowEl);
        continue;
      }
      if (!keepPrice.has(rowEl))
        detach(entry, "price");
      if (!keepVolume.has(rowEl))
        detach(entry, "volume");
    }
    for (const host of markedHosts) {
      let used = false;
      for (const entry of overlays.values()) {
        if (entry.host === host && entry.volume) {
          used = true;
          break;
        }
      }
      if (!used) {
        host.removeAttribute("data-tc-host");
        markedHosts.delete(host);
      }
    }
    for (const layer of layers) {
      if (!layer.isConnected) {
        layers.delete(layer);
        continue;
      }
      if (layer.childElementCount === 0) {
        layer.remove();
        layers.delete(layer);
      }
    }
  }
  function clearOverlays() {
    for (const entry of overlays.values())
      detach(entry);
    overlays.clear();
    for (const layer of layers)
      layer.remove();
    layers.clear();
    for (const host of markedHosts)
      host.removeAttribute("data-tc-host");
    markedHosts.clear();
    volumeStyle?.remove();
    volumeStyle = null;
  }
  function hostFor(row, rowElements) {
    let node = row.parentElement;
    for (let depth = 0;node && depth < 8; depth += 1, node = node.parentElement) {
      let found = 0;
      for (const el of rowElements) {
        if (found >= 2)
          break;
        if (node.contains(el))
          found += 1;
      }
      if (found >= 2)
        return node;
    }
    return row.parentElement ?? document.body;
  }
  function applyCumulativeTotals(rows) {
    const groups = new Map;
    for (const row of rows) {
      if (!row.cumulative)
        continue;
      const list = groups.get(row.cumulative.group) ?? [];
      list.push(row);
      groups.set(row.cumulative.group, list);
    }
    for (const list of groups.values()) {
      list.sort((a, b) => (a.cumulative?.index ?? 0) - (b.cumulative?.index ?? 0));
      let sum = 0;
      for (const row of list) {
        const own = row.totalValue ?? parseNumber(siteText(row.total.el));
        if (own == null || own <= 0)
          continue;
        sum += own;
        row.totalValue = sum;
      }
    }
  }
  function planRows(rows, rate, config) {
    const prices = [];
    const volumes = [];
    const rowElements = rows.map((row) => row.row);
    const hosts = new Map;
    const hostOf = (row) => {
      const existing = hosts.get(row.row);
      if (existing)
        return existing;
      const host = hostFor(row.row, rowElements);
      hosts.set(row.row, host);
      return host;
    };
    for (const row of rows) {
      const priceText = siteText(row.price.el);
      const price = parseNumber(priceText);
      if (config.showPrice && price != null && price > 0) {
        const idr = price * rate;
        const full = formatIdr(idr, {
          prefix: config.prefix,
          mode: config.priceMode,
          precision: "price"
        });
        const fullTitle = formatIdr(idr, { prefix: config.prefix, mode: config.priceMode });
        const compact = formatIdr(idr, { prefix: config.prefix, mode: "compact" });
        const priceMetrics = metricsFor(row.priceCell);
        const amountText = row.amount ? siteText(row.amount.el) : null;
        const amountMetrics = row.amountCell ? metricsFor(row.amountCell) : null;
        const priceTextWidth = priceMetrics ? elementTextWidth(row.price.el, priceText, fontFor(priceMetrics, 1)) : 0;
        const amountTextWidth = amountMetrics && amountText && row.amount ? elementTextWidth(row.amount.el, amountText, fontFor(amountMetrics, 1)) : 0;
        const priceRect = row.priceCell.getBoundingClientRect();
        const amountRect = row.amountCell ? row.amountCell.getBoundingClientRect() : null;
        const priceTextRight = priceRect.left + (priceMetrics?.paddingLeft ?? 0) + priceTextWidth;
        const amountTextLeft = amountRect && amountMetrics ? amountRect.right - amountMetrics.paddingRight - amountTextWidth : priceRect.right;
        const gap = 4;
        const choice = choosePriceText(full, compact, amountTextLeft - priceTextRight - gap, priceMetrics, config.fit);
        prices.push({
          rowEl: row.row,
          host: hostOf(row),
          cell: row.priceCell,
          text: choice.text,
          full: fullTitle,
          fontPx: (priceMetrics?.fontPx ?? 12) * choice.fontEm,
          left: priceTextRight + gap
        });
      }
      if (config.convertTotal) {
        const total = row.totalValue ?? parseNumber(siteText(row.total.el));
        if (total == null || total <= 0)
          continue;
        const idr = total * rate;
        const full = formatIdr(idr, { prefix: config.prefix, mode: config.volumeMode });
        const compact = formatIdr(idr, { prefix: config.prefix, mode: "compact" });
        const metrics = metricsFor(row.totalCell);
        const text = chooseVolumeText(full, compact, metrics, config.fit);
        volumes.push({
          rowEl: row.row,
          host: hostOf(row),
          cell: row.totalCell,
          text,
          full,
          fontPx: metrics?.fontPx ?? 12,
          textWidth: metrics ? measureText(text, fontFor(metrics, 1)) : text.length * 7,
          color: sanitizeColor(config.volumeColor) || metrics?.color || "inherit"
        });
      }
    }
    return { prices, volumes };
  }
  function styleFor(left, top, height, fontPx, color, opacity) {
    return [
      ...BADGE_BASE_STYLE,
      `left:${Math.round(left)}px`,
      `top:${Math.round(top)}px`,
      `height:${Math.round(height)}px`,
      `line-height:${Math.round(height)}px`,
      `font-size:${fontPx.toFixed(2)}px`,
      `color:${color}`,
      `opacity:${opacity}`
    ].join(";");
  }
  function paint(badge, style, text, full) {
    if (badge.dataset["tcStyle"] !== style) {
      badge.dataset["tcStyle"] = style;
      badge.setAttribute("style", `${style};display:inline-block`);
    } else if (badge.style.display === "none") {
      badge.style.display = "inline-block";
    }
    if (badge.textContent !== text)
      badge.textContent = text;
    if (badge.getAttribute("title") !== full)
      badge.setAttribute("title", full);
  }
  function applyOverlays(prices, volumes, config) {
    const keep = new Set;
    const keepPrice = new Set;
    const keepVolume = new Set;
    const pricePlaced = [];
    const volumePlaced = [];
    for (const write of prices) {
      keep.add(write.rowEl);
      keepPrice.add(write.rowEl);
      const entry = overlayFor(write.rowEl, write.host);
      pricePlaced.push({ write, entry, badge: makeBadge(entry, "price") });
    }
    for (const write of volumes) {
      keep.add(write.rowEl);
      keepVolume.add(write.rowEl);
      const entry = overlayFor(write.rowEl, write.host);
      const badge = makeBadge(entry, "volume");
      ensureVolumeCss();
      markHost(write.host);
      if (entry.totalCell !== write.cell) {
        entry.totalCell?.removeAttribute("data-tc-total");
        entry.totalCell = write.cell;
      }
      if (write.cell.getAttribute("data-tc-total") !== "1")
        write.cell.setAttribute("data-tc-total", "1");
      volumePlaced.push({ write, entry, badge });
    }
    cleanupOverlays(keep, keepPrice, keepVolume);
    const pricePositions = pricePlaced.map((item) => ({
      ...item,
      cellRect: item.write.cell.getBoundingClientRect(),
      layerRect: item.entry.layer.getBoundingClientRect()
    }));
    const volumePositions = volumePlaced.map((item) => ({
      ...item,
      cellRect: item.write.cell.getBoundingClientRect(),
      layerRect: item.entry.layer.getBoundingClientRect()
    }));
    const priceColor = sanitizeColor(config.priceColor);
    for (const { write, badge, cellRect, layerRect } of pricePositions) {
      if (cellRect.width <= 0 || cellRect.height <= 0) {
        badge.style.display = "none";
        continue;
      }
      const style = styleFor(write.left - layerRect.left, cellRect.top - layerRect.top, cellRect.height, write.fontPx, priceColor || "inherit", priceColor ? "1" : "0.75");
      paint(badge, style, write.text, write.full);
    }
    for (const { write, badge, cellRect, layerRect } of volumePositions) {
      if (cellRect.width <= 0 || cellRect.height <= 0) {
        badge.style.display = "none";
        continue;
      }
      const width = write.textWidth + 2;
      const style = styleFor(cellRect.right - layerRect.left - width - 2, cellRect.top - layerRect.top, cellRect.height, write.fontPx, write.color, "1");
      paint(badge, style, write.text, write.full);
    }
  }
  function describeOrderbook(site) {
    const adapter = adapterFor(site);
    const rows = adapter.locate(document) ?? [];
    return {
      adapter: adapter.id,
      rows: rows.length,
      sample: rows.slice(0, 3).map((row) => {
        const amount = row.amount ? siteText(row.amount.el) : "?";
        return `${siteText(row.price.el)} × ${amount} = ${siteText(row.total.el)}`;
      })
    };
  }
  function startOrderbook(options) {
    const adapter = adapterFor(options.site);
    let rows = null;
    let locatedAt = 0;
    let observer = null;
    let debounce = null;
    let heartbeat = null;
    let stopped = false;
    const locate = () => {
      const found = adapter.locate(document) ?? [];
      const merged = new Map;
      for (const row of rows ?? []) {
        if (row.row.isConnected)
          merged.set(row.row, row);
      }
      for (const row of found)
        merged.set(row.row, row);
      rows = merged.size > 0 ? [...merged.values()] : null;
      locatedAt = Date.now();
    };
    const tick = () => {
      if (stopped)
        return;
      const stale = !rows || rows.length === 0 || Date.now() - locatedAt > adapter.cacheMs || rows.some((row) => !row.row.isConnected);
      if (stale)
        locate();
      if (!rows || rows.length === 0)
        return;
      const current = [];
      for (const row of rows) {
        const fresh = refreshRow(row);
        if (fresh)
          current.push(fresh);
      }
      if (current.length === 0)
        return;
      applyCumulativeTotals(current);
      const config = options.getConfig();
      const plan = planRows(current, options.getRate(), config);
      applyOverlays(plan.prices, plan.volumes, config);
    };
    const schedule = (delay = 120) => {
      if (stopped || debounce !== null)
        return;
      debounce = setTimeout(() => {
        debounce = null;
        tick();
      }, delay);
    };
    const start = () => {
      observer = new MutationObserver(() => schedule(60));
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
      document.addEventListener("scroll", () => schedule(0), { capture: true, passive: true });
      window.addEventListener("resize", () => schedule(0), { passive: true });
      locate();
      tick();
      heartbeat = setInterval(tick, 500);
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", start, { once: true });
    } else {
      start();
    }
    return {
      rescan: () => {
        rows = null;
        locatedAt = 0;
        schedule(0);
      },
      stop: () => {
        stopped = true;
        if (debounce)
          clearTimeout(debounce);
        if (heartbeat)
          clearInterval(heartbeat);
        observer?.disconnect();
        clearOverlays();
      }
    };
  }

  // src/lib/bybit.ts
  var PANEL_WIDTH = 316;
  var GAP = 4;
  var HEADER_H = 42;
  var SUB_H = 30;
  var COLS_H = 32;
  var MID_H = 40;
  var FOOTER_H = 44;
  var ROW_H = 24;
  var MAX_ROWS = 24;
  var POLL_FALLBACK_MS = 4000;
  var POLL_INTERVAL_MS = 3000;
  var COLLAPSE_KEY = "ui.bybit.collapsed";
  var POS_KEY = "ui.bybit.pos";
  var SELL_COLOR = "#f63649";
  var BUY_COLOR = "#06c167";
  var GOLD = "#ead05a";
  var ACCENT = "#ff9c2e";
  var installed = false;
  var latest = null;
  var restDepth = null;
  var listeners2 = new Set;
  function ingest(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b))
      return;
    const asks = a.filter((row) => Array.isArray(row) && row.length >= 2);
    const bids = b.filter((row) => Array.isArray(row) && row.length >= 2);
    if (!asks.length && !bids.length)
      return;
    latest = { a: asks, b: bids, at: Date.now() };
    for (const listener of listeners2)
      listener();
  }
  function installBybitDepthHook() {
    if (installed)
      return;
    if (typeof Worker === "undefined")
      return;
    installed = true;
    try {
      const proto = Worker.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, "onmessage");
      if (!descriptor?.get || !descriptor.set)
        return;
      Object.defineProperty(proto, "onmessage", {
        configurable: true,
        enumerable: descriptor.enumerable ?? true,
        get: descriptor.get,
        set(handler) {
          const wrapped = function(event) {
            try {
              const message = event?.data;
              if (message && message.topic === "spot.ob_") {
                const data = message.data?.data ?? message.data;
                ingest(data?.a, data?.b);
              }
            } catch {}
            return typeof handler === "function" ? handler.call(this, event) : undefined;
          };
          return descriptor.set?.call(this, wrapped);
        }
      });
    } catch {}
  }
  var CSS = `
:host { all: initial; }
.panel {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  font: 12px/1.2 Inter, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
  color: #ffffff;
  background: #101014;
  border-radius: 0;
  overflow: hidden;
  user-select: none;
}
.panel[data-collapsed="true"] .sub,
.panel[data-collapsed="true"] .cols,
.panel[data-collapsed="true"] .rows,
.panel[data-collapsed="true"] .foot { display: none; }
.head {
  display: flex; align-items: stretch; flex: none;
  height: ${HEADER_H}px; padding-left: 12px;
  background: #101014;
  cursor: move;
}
.tabs { display: flex; align-items: stretch; gap: 16px; flex: 1; }
.tab {
  display: flex; align-items: flex-start; padding-top: 12px;
  font-size: 14px; font-weight: 500; line-height: 18px;
  color: #ffffff; border-bottom: 2px solid transparent;
}
.tab.active { border-bottom-color: ${ACCENT}; }
.tab.muted { color: #6a6e73; cursor: default; pointer-events: none; }
.head .icons { display: flex; align-items: center; gap: 2px; padding-right: 4px; }
.icon {
  all: unset; cursor: pointer; padding: 4px 5px; border-radius: 4px;
  color: #6a6e73; font-size: 13px; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
}
.icon:hover { color: #ffffff; background: rgba(255,255,255,0.06); }
.sub {
  display: flex; align-items: center; gap: 6px; flex: none;
  height: ${SUB_H}px; padding: 0 12px;
  color: #6a6e73; font-size: 12px; font-weight: 500;
}
.sub .pair { color: #ffffff; }
.sub .status { color: #6a6e73; }
.sub .spacer { flex: 1; }
.sub .rate { color: #6a6e73; font-size: 11px; }
.cols {
  display: grid; grid-template-columns: 118px 86px 88px; gap: 0;
  align-items: center; flex: none;
  height: ${COLS_H}px; padding: 0 12px;
  color: #6a6e73; font-size: 12px; font-weight: 500;
}
.cols span:nth-child(2), .cols span:nth-child(3) { text-align: right; }
.cols .arrow { margin-left: 3px; font-size: 9px; }
.rows { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
.sell, .buy { display: flex; flex-direction: column; flex: 0 0 auto; }
.row {
  position: relative; flex: 0 0 ${ROW_H}px; min-height: ${ROW_H}px;
  display: grid; grid-template-columns: 118px 86px 88px; gap: 0;
  align-items: center; padding: 0 12px; overflow: hidden;
  font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.row .depth {
  position: absolute; right: 0; top: 0; height: 100%;
  z-index: 0; transition: width 0.15s ease-out;
}
.row.sell .depth { background: rgba(239, 69, 74, 0.34); }
.row.buy .depth { background: rgba(32, 178, 108, 0.34); }
.row .v { position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; }
.row .v.price { color: ${GOLD}; }
.row .v.qty { color: #ffffff; text-align: right; }
.row .v.total { color: ${GOLD}; text-align: right; }
.mid {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 8px; flex: none;
  height: ${MID_H}px; padding: 0 12px;
  background: #101014;
  border-top: 1px solid #1c1e24; border-bottom: 1px solid #1c1e24;
  font-variant-numeric: tabular-nums;
}
.mid .arrow {
  width: 0; height: 0; flex: none;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
}
.mid.down .arrow { border-top: 8px solid ${SELL_COLOR}; }
.mid.up .arrow { border-bottom: 8px solid ${BUY_COLOR}; }
.mid .cur { font-size: 16px; font-weight: 600; line-height: 18px; }
.mid.down .cur { color: ${SELL_COLOR}; }
.mid.up .cur { color: ${BUY_COLOR}; }
.mid .approx { color: #6a6e73; font-size: 12px; }
.mid .spacer { flex: 1; }
.foot {
  box-sizing: border-box; flex: none;
  height: ${FOOTER_H}px; padding: 11px 12px 13px;
  background: #101014;
}
.ratio {
  position: relative; height: 20px;
  display: flex; align-items: center;
  overflow: hidden; background: #0b0b0d; border-radius: 2px;
}
.ratio .buy-bg, .ratio .sell-bg { position: absolute; top: 0; height: 100%; }
.ratio .buy-bg {
  left: 0; background: rgba(6, 193, 103, 0.20);
  clip-path: polygon(0 0, 100% 0, calc(100% - 7px) 100%, 0 100%);
}
.ratio .sell-bg { right: 0; background: rgba(246, 54, 73, 0.20); }
.ratio .side {
  position: relative; z-index: 1;
  display: flex; align-items: center; gap: 5px;
  font-size: 11px; font-variant-numeric: tabular-nums;
}
.ratio .buy-side { padding-left: 8px; color: ${BUY_COLOR}; }
.ratio .sell-side { margin-left: auto; padding-right: 8px; color: ${SELL_COLOR}; }
.ratio .tag {
  width: 14px; height: 14px; border: 1px solid currentColor; border-radius: 2px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; line-height: 1;
}
`;
  function num(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  var currency = (value) => formatIdr(value, { decimals: 2 });
  var compact = (value) => formatIdr(value, { mode: "compact", compactDecimals: 6 });
  var plainUsdt = (value) => {
    const fixed = Math.abs(value) >= 1;
    return value.toLocaleString("en-US", {
      minimumFractionDigits: fixed ? 2 : 0,
      maximumFractionDigits: fixed ? 2 : 8
    });
  };
  function ratioFromDepth(depth, perSide) {
    const bid = depth.b.slice(0, perSide).reduce((sum, [, qty]) => sum + num(qty), 0);
    const ask = depth.a.slice(0, perSide).reduce((sum, [, qty]) => sum + num(qty), 0);
    const total = bid + ask;
    if (!(total > 0))
      return 50;
    return Math.max(1, Math.min(99, Math.round(bid / total * 100)));
  }
  function convertSide(levels, rate, side, limit) {
    const top = levels.slice(0, Math.max(1, limit));
    let cumulative = 0;
    const rows = top.map(([priceRaw, qtyRaw]) => {
      const price = num(priceRaw);
      const qty = num(qtyRaw);
      const priceIdr = price * rate;
      const levelIdr = qty * priceIdr;
      cumulative += levelIdr;
      return {
        price: currency(priceIdr),
        qty: compact(levelIdr),
        total: compact(cumulative),
        raw: cumulative
      };
    });
    let max = 0;
    for (const row of rows)
      max = Math.max(max, row.raw);
    const converted = rows.map(({ raw, ...row }) => ({ ...row, pct: max > 0 ? raw / max * 100 : 0 }));
    return side === "sell" ? converted.reverse() : converted;
  }
  function mountBybitBook() {
    const host = document.createElement("div");
    host.id = "tradecat-book-host";
    host.style.cssText = `position:fixed;z-index:2147483000;left:0;top:0;width:${PANEL_WIDTH}px;height:400px;display:none;`;
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS;
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
    <div class="head">
      <div class="tabs">
        <span class="tab active">Converted IDR</span>
        <span class="tab muted" title="Use the native panel for recent trades">Recent Trades</span>
      </div>
      <div class="icons">
        <button class="icon" data-act="refresh" title="Refresh depth">↻</button>
        <button class="icon" data-act="dock" title="Dock next to the orderbook">⊞</button>
        <button class="icon" data-act="collapse" title="Collapse">−</button>
      </div>
    </div>
    <div class="sub">
      <span class="pair">—</span>
      <span class="status">waiting…</span>
      <span class="spacer"></span>
      <span class="rate"></span>
    </div>
    <div class="cols"><span>Price (IDR)</span><span>Qty (IDR)</span><span>Total (IDR)<span class="arrow">▾</span></span></div>
    <div class="rows">
      <div class="sell"></div>
      <div class="mid down"><span class="arrow"></span><span class="cur">—</span><span class="approx"></span><span class="spacer"></span></div>
      <div class="buy"></div>
    </div>
    <div class="foot">
      <div class="ratio">
        <div class="buy-bg"></div><div class="sell-bg"></div>
        <div class="side buy-side"><span class="tag">B</span><span class="buy-pct">50%</span></div>
        <div class="side sell-side"><span class="sell-pct">50%</span><span class="tag">S</span></div>
      </div>
    </div>`;
    shadow.append(style, panel);
    const $ = (selector) => panel.querySelector(selector);
    const pairEl = $(".sub .pair");
    const statusEl = $(".sub .status");
    const rateEl = $(".sub .rate");
    const sellEl = $(".sell");
    const buyEl = $(".buy");
    const midEl = $(".mid");
    const curEl = $(".mid .cur");
    const approxEl = $(".mid .approx");
    const buyBgEl = $(".ratio .buy-bg");
    const sellBgEl = $(".ratio .sell-bg");
    const buyPctEl = $(".ratio .buy-pct");
    const sellPctEl = $(".ratio .sell-pct");
    const sellRows = Array.from({ length: MAX_ROWS }, () => makeRow("sell"));
    const buyRows = Array.from({ length: MAX_ROWS }, () => makeRow("buy"));
    sellEl.append(...sellRows.map((row) => row.el));
    buyEl.append(...buyRows.map((row) => row.el));
    let stopped = false;
    let scheduled = false;
    let pollTimer = null;
    let fallbackTimer = null;
    let layoutTimer = null;
    let base = "";
    let quote = "";
    let perSide = 10;
    let manual = getStored(POS_KEY, null);
    let lastMid = 0;
    function makeRow(kind) {
      const el = document.createElement("div");
      el.className = `row ${kind}`;
      const depth = document.createElement("div");
      depth.className = "depth";
      const price = document.createElement("span");
      price.className = "v price";
      const qty = document.createElement("span");
      qty.className = "v qty";
      const total = document.createElement("span");
      total.className = "v total";
      el.append(depth, price, qty, total);
      return { el, depth, price, qty, total };
    }
    const writeSide = (rows, converted) => {
      rows.forEach((row, index) => {
        const data = index < perSide ? converted[index] : undefined;
        if (!data) {
          row.el.style.display = "none";
          return;
        }
        row.el.style.display = "grid";
        row.price.textContent = data.price;
        row.qty.textContent = data.qty;
        row.total.textContent = data.total;
        row.depth.style.width = `${data.pct}%`;
        row.el.title = `${data.price} · ${data.qty} · ${data.total}`;
      });
    };
    const setRatio = (buyPct) => {
      const sellPct = 100 - buyPct;
      buyBgEl.style.width = `${buyPct}%`;
      sellBgEl.style.width = `${sellPct}%`;
      buyPctEl.textContent = `${buyPct}%`;
      sellPctEl.textContent = `${sellPct}%`;
    };
    const nativePrice = () => {
      const el = document.querySelector("#orderBookArea .new-price .price");
      if (!el)
        return null;
      const text = el.textContent ?? "";
      const value = parseNumber(text);
      if (!value || value <= 0)
        return null;
      const cls = typeof el.className === "string" ? el.className : "";
      const up = /spot-buy|themed-text-green|color-buy/i.test(cls) || !/spot-sell/i.test(cls) && value >= lastMid;
      return { value, up };
    };
    const render = () => {
      if (stopped)
        return;
      const depth = latest ?? restDepth;
      const rate = currentRate().rate;
      pairEl.textContent = base && quote ? `${base}/${quote}` : "—";
      rateEl.textContent = rate > 0 ? `1 USDT = ${formatIdr(rate, { mode: "full", prefix: "Rp. " })}` : "rate not set";
      statusEl.textContent = latest ? "live worker" : depth ? "rest fallback" : "waiting…";
      if (!depth || rate <= 0) {
        for (const row of [...sellRows, ...buyRows])
          row.el.style.display = "none";
        curEl.textContent = "—";
        approxEl.textContent = "";
        setRatio(50);
        return;
      }
      const sell = convertSide(depth.a, rate, "sell", perSide);
      const buy = convertSide(depth.b, rate, "buy", perSide);
      writeSide(sellRows, sell);
      writeSide(buyRows, buy);
      setRatio(ratioFromDepth(depth, perSide));
      const native = nativePrice();
      const bestAsk = num(depth.a[0]?.[0]);
      const bestBid = num(depth.b[0]?.[0]);
      const midUsdt = native?.value ?? (bestAsk && bestBid ? (bestAsk + bestBid) / 2 : bestAsk || bestBid);
      const up = native ? native.up : midUsdt >= lastMid;
      if (midUsdt > 0)
        lastMid = midUsdt;
      midEl.classList.toggle("up", up);
      midEl.classList.toggle("down", !up);
      curEl.textContent = midUsdt > 0 ? currency(midUsdt * rate) : "—";
      approxEl.textContent = midUsdt > 0 ? `≈ ${plainUsdt(midUsdt)} USDT` : "";
    };
    const schedule = () => {
      if (scheduled || stopped)
        return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        render();
      });
    };
    const onDepth = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      restDepth = null;
      schedule();
    };
    const loadRest = async () => {
      if (stopped || !base)
        return;
      try {
        const body = await requestJson(`https://api.bybit.com/v5/market/orderbook?category=spot&symbol=${encodeURIComponent(`${base}${quote}`)}&limit=50`, 1e4);
        const result = body?.result;
        if (!result || latest)
          return;
        restDepth = { a: result.a ?? [], b: result.b ?? [], at: Date.now() };
        schedule();
      } catch {}
    };
    const startFallback = () => {
      if (pollTimer || latest || stopped)
        return;
      loadRest();
      pollTimer = setInterval(() => void loadRest(), POLL_INTERVAL_MS);
    };
    const gridItemOf = (selector) => {
      const inner = document.querySelector(selector);
      return inner?.closest(".react-grid-item") ?? inner;
    };
    const place = (left, top, width, height) => {
      const maxLeft = Math.max(4, window.innerWidth - width - 4);
      const maxTop = Math.max(4, window.innerHeight - 120);
      const x = Math.min(Math.max(4, left), maxLeft);
      const y = Math.min(Math.max(4, top), maxTop);
      host.style.left = `${Math.round(x)}px`;
      host.style.top = `${Math.round(y)}px`;
      host.style.width = `${Math.round(width)}px`;
      host.style.height = `${Math.round(Math.max(300, Math.min(height, window.innerHeight - y - 8)))}px`;
      host.style.display = "";
    };
    const setChartWidth = (width) => {
      const chart = gridItemOf("#sfeKlineArea");
      if (!chart)
        return;
      const target = `${Math.round(Math.max(260, width))}px`;
      if (chart.style.width !== target)
        chart.style.width = target;
    };
    let bookTransform = null;
    const translateOf = (el) => {
      const match = /translate\(\s*(-?[\d.]+)px\s*,\s*(-?[\d.]+)px\s*\)/.exec(el.style.transform);
      if (!match)
        return null;
      return { x: Number(match[1]), y: Number(match[2]) };
    };
    const restoreBookPosition = () => {
      const book = gridItemOf("#orderBookArea");
      if (book && bookTransform !== null)
        book.style.transform = bookTransform;
    };
    const dock = () => {
      const chart = gridItemOf("#sfeKlineArea");
      const book = gridItemOf("#orderBookArea");
      if (!chart || !book)
        return false;
      const chartRect = chart.getBoundingClientRect();
      const bookRect = book.getBoundingClientRect();
      if (bookRect.width < 100 || bookRect.height < 100)
        return false;
      const trade = document.querySelector("#sfeExchangeMainRight");
      const rightLimit = trade?.getBoundingClientRect().left ?? window.innerWidth - 4;
      const available = rightLimit - chartRect.left;
      const panelWidth = Math.min(PANEL_WIDTH, available - 300 - bookRect.width - GAP * 3);
      const chartWidth = available - bookRect.width - panelWidth - GAP * 3;
      if (panelWidth >= 240 && chartWidth >= 300) {
        if (bookTransform === null)
          bookTransform = book.style.transform;
        const parent = book.parentElement;
        const parentLeft = parent?.getBoundingClientRect().left ?? 0;
        const current = translateOf(book);
        const targetLeft = chartRect.left + chartWidth + GAP;
        const x = targetLeft - parentLeft;
        const y = current?.y ?? 4;
        setChartWidth(chartWidth);
        book.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
        place(targetLeft + bookRect.width + GAP, bookRect.top, panelWidth, bookRect.height);
        return true;
      }
      restoreBookPosition();
      const restored = book.getBoundingClientRect();
      const left = restored.left - PANEL_WIDTH - GAP;
      const fallbackChartWidth = left - chartRect.left - GAP;
      if (fallbackChartWidth >= 300) {
        setChartWidth(fallbackChartWidth);
        place(left, restored.top, PANEL_WIDTH, restored.height);
        return true;
      }
      setChartWidth(restored.left - chartRect.left - GAP);
      place(window.innerWidth - PANEL_WIDTH - 14, Math.max(8, window.innerHeight - 460), PANEL_WIDTH, 440);
      return true;
    };
    const undockChart = () => {
      restoreBookPosition();
      const chart = gridItemOf("#sfeKlineArea");
      const book = gridItemOf("#orderBookArea");
      if (!chart || !book)
        return;
      const chartRect = chart.getBoundingClientRect();
      const bookRect = book.getBoundingClientRect();
      setChartWidth(bookRect.left - chartRect.left - GAP);
    };
    const updateRowCount = () => {
      const collapsed = panel.dataset["collapsed"] === "true";
      const height = host.getBoundingClientRect().height;
      if (collapsed) {
        perSide = 0;
        return;
      }
      const canvas = document.querySelector("#orderBookArea canvas");
      const canvasHeight = canvas?.getBoundingClientRect().height ?? 0;
      const nativeRows = canvasHeight > 0 ? Math.max(1, Math.round(canvasHeight / ROW_H)) : MAX_ROWS;
      const fit = Math.max(1, Math.floor((height - HEADER_H - SUB_H - COLS_H - MID_H - FOOTER_H) / (ROW_H * 2)));
      perSide = Math.max(1, Math.min(MAX_ROWS, nativeRows, fit));
    };
    const layout = () => {
      if (stopped)
        return;
      const collapsed = panel.dataset["collapsed"] === "true";
      if (manual) {
        undockChart();
        place(manual.left, manual.top, PANEL_WIDTH, host.getBoundingClientRect().height || 668);
      } else if (!dock()) {
        host.style.display = "none";
        return;
      }
      if (collapsed)
        host.style.height = `${HEADER_H}px`;
      updateRowCount();
      render();
    };
    const syncPair = () => {
      const pair = currentPair();
      if (!pair) {
        host.style.display = "none";
        return;
      }
      if (pair.base === base && pair.quote === quote)
        return;
      base = pair.base;
      quote = pair.quote;
      latest = null;
      restDepth = null;
      lastMid = 0;
      schedule();
      if (fallbackTimer)
        clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(startFallback, POLL_FALLBACK_MS);
    };
    const saveManual = () => {
      const rect = host.getBoundingClientRect();
      manual = { left: Math.round(rect.left), top: Math.round(rect.top) };
      setStored(POS_KEY, manual);
    };
    const setCollapsed = (collapsed) => {
      panel.dataset["collapsed"] = String(collapsed);
      $('[data-act="collapse"]').textContent = collapsed ? "+" : "−";
      setStored(COLLAPSE_KEY, collapsed);
      if (collapsed) {
        host.style.height = `${HEADER_H}px`;
      } else {
        layout();
      }
      updateRowCount();
      render();
    };
    panel.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target)
        return;
      const action = target.dataset["act"];
      if (action === "refresh") {
        loadRest();
        schedule();
      }
      if (action === "dock") {
        manual = null;
        setStored(POS_KEY, null);
        layout();
      }
      if (action === "collapse") {
        setCollapsed(panel.dataset["collapsed"] !== "true");
      }
    });
    const head = $(".head");
    let drag = null;
    head.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-act]"))
        return;
      const rect = host.getBoundingClientRect();
      drag = { startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
      try {
        head.setPointerCapture(event.pointerId);
      } catch {}
      event.preventDefault();
    });
    head.addEventListener("pointermove", (event) => {
      if (!drag)
        return;
      const left = Math.max(4, Math.min(window.innerWidth - 120, drag.left + event.clientX - drag.startX));
      const top = Math.max(4, Math.min(window.innerHeight - 60, drag.top + event.clientY - drag.startY));
      host.style.left = `${Math.round(left)}px`;
      host.style.top = `${Math.round(top)}px`;
      host.style.display = "";
    });
    head.addEventListener("pointerup", (event) => {
      if (!drag)
        return;
      drag = null;
      try {
        head.releasePointerCapture(event.pointerId);
      } catch {}
      saveManual();
      undockChart();
    });
    const mount = () => {
      if (!document.body) {
        requestAnimationFrame(mount);
        return;
      }
      document.body.appendChild(host);
      if (getStored(COLLAPSE_KEY, false)) {
        panel.dataset["collapsed"] = "true";
        $('[data-act="collapse"]').textContent = "+";
      }
      syncPair();
      layout();
      listeners2.add(onDepth);
      window.addEventListener("resize", layout, { passive: true });
      window.addEventListener("scroll", layout, { passive: true, capture: true });
      layoutTimer = setInterval(layout, 800);
      if (fallbackTimer)
        clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(startFallback, POLL_FALLBACK_MS);
      schedule();
    };
    mount();
    return {
      refresh: () => {
        syncPair();
        layout();
        schedule();
      },
      destroy: () => {
        stopped = true;
        listeners2.delete(onDepth);
        window.removeEventListener("resize", layout);
        window.removeEventListener("scroll", layout, { capture: true });
        if (pollTimer)
          clearInterval(pollTimer);
        if (fallbackTimer)
          clearTimeout(fallbackTimer);
        if (layoutTimer)
          clearInterval(layoutTimer);
        undockChart();
        host.remove();
      },
      describe: () => {
        const depth = latest ?? restDepth;
        const rows = depth ? Math.min(depth.a.length, perSide) + Math.min(depth.b.length, perSide) : 0;
        const sample = sellRows[Math.max(0, perSide - 1)]?.el.textContent?.trim().replace(/\s+/g, " ") ?? "";
        return { adapter: "bybit:converted-book", rows, sample: sample ? [sample] : [] };
      }
    };
  }

  // src/lib/okx.ts
  var PANEL_WIDTH2 = 300;
  var MIN_PANEL_WIDTH = 240;
  var MIN_CHART_WIDTH = 280;
  var GAP2 = 4;
  var HEADER_H2 = 40;
  var SUB_H2 = 30;
  var COLS_H2 = 32;
  var MID_H2 = 35;
  var FOOTER_H2 = 41;
  var ROW_H2 = 23;
  var MAX_ROWS2 = 24;
  var MAX_LEVELS = 100;
  var WS_URL = "wss://ws.okx.com/ws/v5/public";
  var REST_URL = "https://www.okx.com/api/v5/market/books";
  var FALLBACK_DELAY_MS = 4000;
  var POLL_INTERVAL_MS2 = 3000;
  var RECONNECT_MS = 3000;
  var SELL_COLOR2 = "#f6465d";
  var BUY_COLOR2 = "#0ecb81";
  var GOLD2 = "#ead05a";
  var MUTED = "#909090";
  var BAR_BUY = "#25a750";
  var BAR_SELL = "#ca3f64";
  var latest2 = null;
  var restDepth2 = null;
  var socket = null;
  var socketKey = "";
  var reconnectTimer = null;
  var stoppedFeed = false;
  var listeners3 = new Set;
  var asks = new Map;
  var bids = new Map;
  var activeInst = "";
  function num2(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  function applySide(map, rows) {
    if (!Array.isArray(rows))
      return;
    for (const row of rows) {
      if (!Array.isArray(row) || row.length < 2)
        continue;
      const price = String(row[0]);
      const size = num2(row[1]);
      if (!(num2(price) > 0))
        continue;
      if (size > 0)
        map.set(price, size);
      else
        map.delete(price);
    }
  }
  function sortLevels(map, side) {
    const rows = [...map.entries()].filter(([, size]) => size > 0);
    rows.sort((a, b) => side === "ask" ? num2(a[0]) - num2(b[0]) : num2(b[0]) - num2(a[0]));
    return rows.slice(0, MAX_LEVELS).map(([price, size]) => [price, String(size)]);
  }
  function publish2() {
    if (stoppedFeed)
      return;
    const a = sortLevels(asks, "ask");
    const b = sortLevels(bids, "bid");
    if (!a.length && !b.length)
      return;
    latest2 = { a, b, at: Date.now(), source: "ws" };
    restDepth2 = null;
    for (const listener of listeners3)
      listener();
  }
  function ingest2(message) {
    if (!message || typeof message !== "object")
      return;
    const arg = message.arg;
    if (!arg || arg.channel !== "books" || String(arg.instId).toUpperCase() !== activeInst)
      return;
    const data = Array.isArray(message.data) ? message.data[0] : null;
    if (!data)
      return;
    if (message.action === "snapshot") {
      asks = new Map;
      bids = new Map;
    }
    applySide(asks, data.asks);
    applySide(bids, data.bids);
    publish2();
  }
  function closeSocket() {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (socket) {
      try {
        socket.onopen = null;
        socket.onmessage = null;
        socket.onerror = null;
        socket.onclose = null;
        socket.close();
      } catch {}
      socket = null;
    }
  }
  function connect(pair) {
    const instId = `${pair.base}-${pair.quote}`.toUpperCase();
    activeInst = instId;
    if (socketKey === instId && socket)
      return;
    socketKey = instId;
    closeSocket();
    if (stoppedFeed || typeof WebSocket === "undefined")
      return;
    try {
      const ws = new WebSocket(WS_URL);
      socket = ws;
      ws.onopen = () => {
        try {
          ws.send(JSON.stringify({ op: "subscribe", args: [{ channel: "books", instId }] }));
        } catch {}
      };
      ws.onmessage = (event) => {
        try {
          ingest2(typeof event.data === "string" ? JSON.parse(event.data) : null);
        } catch {}
      };
      ws.onerror = () => {};
      ws.onclose = () => {
        if (stoppedFeed)
          return;
        socket = null;
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          if (activeInst === instId)
            connect(pair);
        }, RECONNECT_MS);
      };
    } catch {
      socket = null;
    }
  }
  function resetFeed() {
    latest2 = null;
    restDepth2 = null;
    asks = new Map;
    bids = new Map;
    activeInst = "";
    socketKey = "";
    closeSocket();
  }
  var CSS2 = `
:host { all: initial; }
.panel {
  position: absolute; inset: 0;
  display: flex; flex-direction: column;
  font: 12px/1.2 Inter, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
  color: #ffffff; background: #000000;
  border-radius: 0; overflow: hidden; user-select: none;
}
.head {
  display: flex; align-items: stretch; flex: none;
  height: ${HEADER_H2}px; padding-left: 8px;
  background: #000000;
}
.tabs { display: flex; align-items: stretch; gap: 16px; flex: 1; }
.tab {
  display: flex; align-items: flex-start; padding-top: 13px;
  font-size: 14px; font-weight: 400; line-height: 14px;
  color: #fafafa;
}
.tab.active { color: #fafafa; }
.tab.muted { color: ${MUTED}; cursor: default; pointer-events: none; }
.head .icons { display: flex; align-items: center; gap: 2px; padding-right: 4px; }
.icon {
  all: unset; cursor: pointer; padding: 4px 5px; border-radius: 4px;
  color: ${MUTED}; font-size: 13px; line-height: 1;
  display: inline-flex; align-items: center; justify-content: center;
}
.icon:hover { color: #ffffff; background: rgba(255,255,255,0.06); }
.sub {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 6px; flex: none;
  height: ${SUB_H2}px; padding: 6px 12px 0;
  color: ${MUTED}; font-size: 12px; font-weight: 400;
}
.sub .pair { color: #fafafa; }
.sub .status { color: ${MUTED}; }
.sub .spacer { flex: 1; }
.sub .rate { color: ${MUTED}; font-size: 11px; }
.cols {
  box-sizing: border-box;
  display: grid; grid-template-columns: 118px 82px 76px; gap: 0;
  align-items: center; flex: none;
  height: 16px; margin: 10px 0 6px; padding: 0 12px;
  color: ${MUTED}; font-size: 12px; font-weight: 400; line-height: 16px;
}
.cols span:nth-child(2), .cols span:nth-child(3) { text-align: right; }
.rows { display: flex; flex-direction: column; flex: 1; min-height: 0; overflow: hidden; }
.sell, .buy { display: flex; flex-direction: column; flex: 0 0 auto; }
.row {
  position: relative; flex: 0 0 ${ROW_H2}px; min-height: ${ROW_H2}px;
  display: grid; grid-template-columns: 118px 82px 76px; gap: 0;
  align-items: center; padding: 0 12px; overflow: hidden;
  font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap;
}
.row .depth {
  position: absolute; right: 0; top: 0; height: 100%;
  z-index: 0; transition: width 0.15s ease-out;
}
.row.sell .depth { background: rgba(246, 70, 93, 0.28); }
.row.buy .depth { background: rgba(14, 203, 129, 0.28); }
.row .v { position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; }
.row .v.price { color: ${GOLD2}; }
.row .v.qty { color: #ffffff; text-align: right; }
.row .v.total { color: ${GOLD2}; text-align: right; }
.mid {
  box-sizing: border-box;
  display: flex; align-items: center; gap: 8px; flex: none;
  height: ${MID_H2}px; padding: 0 12px;
  background: #000000;
  border-top: 1px solid #1c1e24; border-bottom: 1px solid #1c1e24;
  font-variant-numeric: tabular-nums;
}
.mid .arrow {
  width: 0; height: 0; flex: none;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
}
.mid.down .arrow { border-top: 8px solid ${SELL_COLOR2}; }
.mid.up .arrow { border-bottom: 8px solid ${BUY_COLOR2}; }
.mid .cur { font-size: 16px; font-weight: 600; line-height: 18px; }
.mid.down .cur { color: ${SELL_COLOR2}; }
.mid.up .cur { color: ${BUY_COLOR2}; }
.mid .approx { color: #6a6e73; font-size: 12px; }
.mid .spacer { flex: 1; }
.foot {
  box-sizing: border-box; flex: none;
  height: ${FOOTER_H2}px; padding: 13px 12px 8px;
  background: #000000;
}
.ratio {
  position: relative; height: 20px;
  display: flex; align-items: center;
  overflow: hidden; background: #0b0b0d;
}
.ratio .buy-bg, .ratio .sell-bg { position: absolute; top: 0; height: 100%; }
.ratio .buy-bg { left: 0; background: rgba(37, 167, 80, 0.20); }
.ratio .sell-bg { right: 0; background: rgba(202, 63, 100, 0.20); }
.ratio .side {
  position: relative; z-index: 1;
  display: flex; align-items: center; gap: 5px;
  font-size: 12px; font-variant-numeric: tabular-nums;
}
.ratio .buy-side { padding-left: 0; color: ${BAR_BUY}; }
.ratio .sell-side { margin-left: auto; padding-right: 0; color: ${BAR_SELL}; }
.ratio .tag {
  width: 18px; height: 18px; border: 1px solid currentColor; border-radius: 2px;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 12px; line-height: 1;
}
`;
  var currency2 = (value) => formatIdr(value, { decimals: 2 });
  var compact2 = (value) => formatIdr(value, { mode: "compact", compactDecimals: 6 });
  var plainUsdt2 = (value) => {
    const fixed = Math.abs(value) >= 1;
    return value.toLocaleString("en-US", {
      minimumFractionDigits: fixed ? 2 : 0,
      maximumFractionDigits: fixed ? 2 : 8
    });
  };
  function ratioFromDepth2(depth, perSide) {
    const bid = depth.b.slice(0, perSide).reduce((sum, [, qty]) => sum + num2(qty), 0);
    const ask = depth.a.slice(0, perSide).reduce((sum, [, qty]) => sum + num2(qty), 0);
    const total = bid + ask;
    if (!(total > 0))
      return 50;
    return Math.max(1, Math.min(99, Math.round(bid / total * 100)));
  }
  function convertSide2(levels, rate, side, limit) {
    const top = levels.slice(0, Math.max(1, limit));
    let cumulative = 0;
    const rows = top.map(([priceRaw, qtyRaw]) => {
      const price = num2(priceRaw);
      const qty = num2(qtyRaw);
      const priceIdr = price * rate;
      const levelIdr = qty * priceIdr;
      cumulative += levelIdr;
      return {
        price: currency2(priceIdr),
        qty: compact2(levelIdr),
        total: compact2(cumulative),
        raw: cumulative
      };
    });
    let max = 0;
    for (const row of rows)
      max = Math.max(max, row.raw);
    const converted = rows.map(({ raw, ...row }) => ({ ...row, pct: max > 0 ? raw / max * 100 : 0 }));
    return side === "sell" ? converted.reverse() : converted;
  }
  function mountOkxBook() {
    stoppedFeed = false;
    const host = document.createElement("div");
    host.id = "tradecat-book-host";
    host.style.cssText = `position:absolute;z-index:20;left:0;top:0;width:${PANEL_WIDTH2}px;height:400px;display:none;`;
    const shadow = host.attachShadow({ mode: "open" });
    const splitterStyle = document.createElement("style");
    splitterStyle.textContent = `.flexlayout__splitter { background: transparent !important; }
.flexlayout__splitter:hover, .flexlayout__splitter:active { background: #2e2e2e !important; }`;
    (document.head ?? document.documentElement).appendChild(splitterStyle);
    const style = document.createElement("style");
    style.textContent = CSS2;
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
    <div class="head">
      <div class="tabs">
        <span class="tab active">Converted IDR</span>
        <span class="tab muted" title="Use the native panel for last trades">Last trades</span>
      </div>
      <div class="icons">
        <button class="icon" data-act="refresh" title="Refresh depth">↻</button>
      </div>
    </div>
    <div class="sub">
      <span class="pair">—</span>
      <span class="status">waiting…</span>
      <span class="spacer"></span>
      <span class="rate"></span>
    </div>
    <div class="cols"><span>Price (IDR)</span><span>Qty (IDR)</span><span>Total (IDR)</span></div>
    <div class="rows">
      <div class="sell"></div>
      <div class="mid down"><span class="arrow"></span><span class="cur">—</span><span class="approx"></span><span class="spacer"></span></div>
      <div class="buy"></div>
    </div>
    <div class="foot">
      <div class="ratio">
        <div class="buy-bg"></div><div class="sell-bg"></div>
        <div class="side buy-side"><span class="tag">B</span><span class="buy-pct">50%</span></div>
        <div class="side sell-side"><span class="sell-pct">50%</span><span class="tag">S</span></div>
      </div>
    </div>`;
    shadow.append(style, panel);
    const $ = (selector) => panel.querySelector(selector);
    const pairEl = $(".sub .pair");
    const statusEl = $(".sub .status");
    const rateEl = $(".sub .rate");
    const colsEl = $(".cols");
    const footEl = $(".foot");
    const sellEl = $(".sell");
    const buyEl = $(".buy");
    const midEl = $(".mid");
    const curEl = $(".mid .cur");
    const approxEl = $(".mid .approx");
    const buyBgEl = $(".ratio .buy-bg");
    const sellBgEl = $(".ratio .sell-bg");
    const buyPctEl = $(".ratio .buy-pct");
    const sellPctEl = $(".ratio .sell-pct");
    const sellRows = Array.from({ length: MAX_ROWS2 }, () => makeRow("sell"));
    const buyRows = Array.from({ length: MAX_ROWS2 }, () => makeRow("buy"));
    sellEl.append(...sellRows.map((row) => row.el));
    buyEl.append(...buyRows.map((row) => row.el));
    let stopped = false;
    let scheduled = false;
    let pollTimer = null;
    let fallbackTimer = null;
    let layoutTimer = null;
    let base = "";
    let quote = "";
    let perSide = 10;
    let lastMid = 0;
    let layoutRoot = null;
    const originalWidths = new Map;
    const originalLefts = new Map;
    let paneApplied = false;
    function makeRow(kind) {
      const el = document.createElement("div");
      el.className = `row ${kind}`;
      const depth = document.createElement("div");
      depth.className = "depth";
      const price = document.createElement("span");
      price.className = "v price";
      const qty = document.createElement("span");
      qty.className = "v qty";
      const total = document.createElement("span");
      total.className = "v total";
      el.append(depth, price, qty, total);
      return { el, depth, price, qty, total };
    }
    const setRatio = (buyPct) => {
      const sellPct = 100 - buyPct;
      buyBgEl.style.width = `${buyPct}%`;
      sellBgEl.style.width = `${sellPct}%`;
      buyPctEl.textContent = `${buyPct}%`;
      sellPctEl.textContent = `${sellPct}%`;
    };
    const writeSide = (rows, converted) => {
      rows.forEach((row, index) => {
        const data = index < perSide ? converted[index] : undefined;
        if (!data) {
          row.el.style.display = "none";
          return;
        }
        row.el.style.display = "grid";
        row.price.textContent = data.price;
        row.qty.textContent = data.qty;
        row.total.textContent = data.total;
        row.depth.style.width = `${data.pct}%`;
        row.el.title = `${data.price} · ${data.qty} · ${data.total}`;
      });
    };
    const nativePrice = () => {
      const wrap = document.querySelector('[class*="index_priceWrap" i]');
      const el = wrap?.querySelector('[class*="index_tickerPrice" i], button') ?? null;
      if (!el)
        return null;
      const value = parseNumber(el.textContent ?? "");
      if (!value || value <= 0)
        return null;
      const cls = typeof wrap?.className === "string" ? wrap.className : "";
      const up = /(?:^|[_-])up(?:[_-]|$)/i.test(cls) || !/(?:^|[_-])down(?:[_-]|$)/i.test(cls) && value >= lastMid;
      return { value, up };
    };
    const render = () => {
      if (stopped)
        return;
      const depth = latest2 ?? restDepth2;
      const rate = currentRate().rate;
      pairEl.textContent = base && quote ? `${base}/${quote}` : "—";
      rateEl.textContent = rate > 0 ? `1 USDT = ${formatIdr(rate, { mode: "full", prefix: "Rp. " })}` : "rate not set";
      statusEl.textContent = latest2 ? "live ws" : restDepth2 ? "rest fallback" : "waiting…";
      if (!depth || rate <= 0) {
        for (const row of [...sellRows, ...buyRows])
          row.el.style.display = "none";
        curEl.textContent = "—";
        approxEl.textContent = "";
        setRatio(50);
        return;
      }
      writeSide(sellRows, convertSide2(depth.a, rate, "sell", perSide));
      writeSide(buyRows, convertSide2(depth.b, rate, "buy", perSide));
      setRatio(ratioFromDepth2(depth, perSide));
      const native = nativePrice();
      const bestAsk = num2(depth.a[0]?.[0]);
      const bestBid = num2(depth.b[0]?.[0]);
      const midUsdt = native?.value ?? (bestAsk && bestBid ? (bestAsk + bestBid) / 2 : bestAsk || bestBid);
      const up = native ? native.up : midUsdt >= lastMid;
      if (midUsdt > 0)
        lastMid = midUsdt;
      midEl.classList.toggle("up", up);
      midEl.classList.toggle("down", !up);
      curEl.textContent = midUsdt > 0 ? currency2(midUsdt * rate) : "—";
      approxEl.textContent = midUsdt > 0 ? `≈ ${plainUsdt2(midUsdt)} USDT` : "";
    };
    const schedule = () => {
      if (scheduled || stopped)
        return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        render();
      });
    };
    const onDepth = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
      schedule();
    };
    const loadRest = async () => {
      if (stopped || !base || !quote || latest2)
        return;
      try {
        const body = await requestJson(`${REST_URL}?instId=${encodeURIComponent(`${base}-${quote}`)}&sz=50`, 1e4);
        const row = body?.data?.[0];
        if (!row || latest2)
          return;
        restDepth2 = { a: row.asks ?? [], b: row.bids ?? [], at: Date.now(), source: "rest" };
        schedule();
      } catch {}
    };
    const startFallback = () => {
      if (pollTimer || latest2 || stopped)
        return;
      loadRest();
      pollTimer = setInterval(() => {
        if (!latest2)
          loadRest();
      }, POLL_INTERVAL_MS2);
    };
    const tabsetFor = (label) => {
      const buttons = Array.from(document.querySelectorAll(".flexlayout__tab_button"));
      const button = buttons.find((item) => label.test((item.textContent ?? "").replace(/\s+/g, " ").trim()));
      return button?.closest(".flexlayout__tabset") ?? null;
    };
    const rememberWidth = (el) => {
      if (!originalWidths.has(el))
        originalWidths.set(el, el.style.width);
    };
    const setWidth = (el, width) => {
      rememberWidth(el);
      const value = `${Math.round(width)}px`;
      if (el.style.width !== value)
        el.style.width = value;
    };
    const rememberLeft = (el) => {
      if (!originalLefts.has(el))
        originalLefts.set(el, el.style.left);
    };
    const setLeft = (el, left) => {
      rememberLeft(el);
      const value = `${Math.round(left)}px`;
      if (el.style.left !== value)
        el.style.left = value;
    };
    const restorePaneStyles = () => {
      for (const [el, width] of originalWidths)
        el.style.width = width;
      for (const [el, left] of originalLefts)
        el.style.left = left;
      originalWidths.clear();
      originalLefts.clear();
    };
    const isPane = (el) => el instanceof HTMLElement && (el.classList.contains("flexlayout__tabset") || el.classList.contains("flexlayout__tab"));
    const styleNumber = (el, key) => {
      const value = parseFloat(el.style[key]);
      return Number.isFinite(value) ? value : null;
    };
    const shrinkLeftColumn = (layout, chartLeft, bookLeft, targetRight, bookTop, bookBottom) => {
      for (const el of Array.from(layout.children)) {
        if (!isPane(el))
          continue;
        const left = styleNumber(el, "left");
        const width = styleNumber(el, "width");
        const top = styleNumber(el, "top");
        const height = styleNumber(el, "height");
        if (left === null || width === null || top === null || height === null)
          continue;
        if (left < chartLeft - 1 || left >= bookLeft - 1)
          continue;
        if (!(top < bookBottom - 4 && top + height > bookTop + 1))
          continue;
        rememberWidth(el);
        const original = parseFloat(originalWidths.get(el) ?? "");
        const maxWidth = Number.isFinite(original) ? original : width;
        const desired = Math.max(1, Math.min(maxWidth, targetRight - left));
        if (Math.abs(desired - width) > 1)
          setWidth(el, desired);
      }
    };
    const moveBookColumn = (layout, book, newLeft) => {
      const oldLeft = styleNumber(book, "left");
      const top = styleNumber(book, "top");
      const height = styleNumber(book, "height");
      setLeft(book, newLeft);
      if (oldLeft === null || top === null)
        return;
      for (const el of Array.from(layout.children)) {
        if (!(el instanceof HTMLElement) || !el.classList.contains("flexlayout__tab"))
          continue;
        const left = styleNumber(el, "left");
        const tabTop = styleNumber(el, "top");
        if (left === null || tabTop === null)
          continue;
        const inBookRow = tabTop >= top - 1 && (height === null || tabTop < top + height - 1);
        if (Math.abs(left - oldLeft) < 1 && inBookRow)
          setLeft(el, newLeft);
      }
    };
    const rightLimitFor = (layout, bookRect, rootRect) => {
      let limit = Math.min(rootRect.right, window.innerWidth);
      for (const el of Array.from(layout.children)) {
        if (!isPane(el))
          continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1)
          continue;
        if (rect.left > bookRect.right + 1 && rect.left < limit)
          limit = rect.left;
      }
      return limit;
    };
    const hidePane = () => {
      if (paneApplied)
        restorePaneStyles();
      paneApplied = false;
      host.style.display = "none";
    };
    const applyPane = () => {
      const root = document.querySelector(".flexlayout__layout");
      if (!root) {
        hidePane();
        return false;
      }
      if (root !== layoutRoot) {
        restorePaneStyles();
        layoutRoot = root;
      }
      const book = tabsetFor(/^Order book\b/i);
      const chart = tabsetFor(/^Chart\b/i);
      if (!book || !chart) {
        hidePane();
        return false;
      }
      if (host.parentElement !== root)
        root.appendChild(host);
      const rootRect = root.getBoundingClientRect();
      const bookRect = book.getBoundingClientRect();
      const chartRect = chart.getBoundingClientRect();
      const bookWidth = bookRect.width;
      const bookTop = styleNumber(book, "top") ?? bookRect.top - rootRect.top;
      const bookHeight = styleNumber(book, "height") ?? bookRect.height;
      const bookBottom = bookTop + bookHeight;
      const rightLimit = rightLimitFor(root, bookRect, rootRect);
      const available = rightLimit - chartRect.left;
      const maxPanel = available - MIN_CHART_WIDTH - bookWidth - GAP2 * 3;
      if (maxPanel < MIN_PANEL_WIDTH) {
        hidePane();
        return false;
      }
      const panelWidth = Math.min(PANEL_WIDTH2, maxPanel);
      const chartWidth = available - bookWidth - panelWidth - GAP2 * 3;
      const rootLeft = rootRect.left;
      const chartLeft = chartRect.left - rootLeft;
      const newBookLeft = chartLeft + chartWidth + GAP2;
      const targetRight = newBookLeft - GAP2;
      shrinkLeftColumn(root, chartLeft, newBookLeft, targetRight, bookTop, bookBottom);
      moveBookColumn(root, book, newBookLeft);
      host.style.left = `${Math.round(newBookLeft + bookWidth + GAP2)}px`;
      host.style.top = `${Math.round(bookTop)}px`;
      host.style.width = `${Math.round(panelWidth)}px`;
      host.style.height = `${Math.round(bookHeight)}px`;
      host.style.display = "";
      paneApplied = true;
      return true;
    };
    const updateRowCount = () => {
      const height = host.getBoundingClientRect().height;
      const book = tabsetFor(/^Order book\b/i);
      const bookRect = book?.getBoundingClientRect() ?? null;
      const textCanvases = Array.from(document.querySelectorAll('canvas[class*="index_canvas"][class*="-text"]')).map((canvas) => canvas.getBoundingClientRect()).filter((rect) => rect.width > 0 && rect.height > 0).sort((a, b) => a.top - b.top);
      const ask = textCanvases[0];
      const bid = textCanvases[1];
      if (bookRect && ask && bid) {
        const rowsStart = Math.max(HEADER_H2, ask.top - bookRect.top);
        const colsTop = Math.max(0, rowsStart - HEADER_H2 - SUB_H2 - 16 - 6);
        colsEl.style.marginTop = `${Math.round(colsTop)}px`;
        const midHeight = Math.max(20, Math.min(70, bid.top - ask.bottom));
        midEl.style.height = `${Math.round(midHeight)}px`;
        const footerHeight = Math.max(24, bookRect.bottom - bid.bottom);
        footEl.style.height = `${Math.round(footerHeight)}px`;
        const bar = document.querySelector('[class*="index_buySellPk__"]');
        const barRect = bar?.getBoundingClientRect();
        if (barRect) {
          footEl.style.paddingTop = `${Math.max(0, Math.round(barRect.top - bid.bottom))}px`;
          footEl.style.paddingBottom = `${Math.max(0, Math.round(bookRect.bottom - barRect.bottom))}px`;
        }
        const nativeRows = Math.max(1, Math.round(ask.height / ROW_H2));
        perSide = Math.min(MAX_ROWS2, nativeRows);
        return;
      }
      const fit = Math.max(1, Math.floor((height - HEADER_H2 - SUB_H2 - COLS_H2 - MID_H2 - FOOTER_H2) / (ROW_H2 * 2)));
      perSide = Math.max(1, Math.min(MAX_ROWS2, fit));
    };
    const layout = () => {
      if (stopped)
        return;
      if (!applyPane())
        return;
      updateRowCount();
      render();
    };
    const syncPair = () => {
      const pair = currentPair();
      if (!pair) {
        host.style.display = "none";
        base = "";
        quote = "";
        resetFeed();
        return;
      }
      if (pair.base === base && pair.quote === quote)
        return;
      base = pair.base;
      quote = pair.quote;
      resetFeed();
      lastMid = 0;
      connect(pair);
      if (fallbackTimer)
        clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
      schedule();
    };
    panel.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target)
        return;
      const action = target.dataset["act"];
      if (action === "refresh") {
        resetFeed();
        if (base && quote)
          connect({ base, quote });
        if (fallbackTimer)
          clearTimeout(fallbackTimer);
        fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
        loadRest();
        schedule();
      }
    });
    const mount = () => {
      if (!document.body) {
        requestAnimationFrame(mount);
        return;
      }
      document.body.appendChild(host);
      syncPair();
      layout();
      listeners3.add(onDepth);
      window.addEventListener("resize", layout, { passive: true });
      window.addEventListener("scroll", layout, { passive: true, capture: true });
      layoutTimer = setInterval(layout, 800);
      if (fallbackTimer)
        clearTimeout(fallbackTimer);
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS);
      schedule();
    };
    mount();
    return {
      refresh: () => {
        syncPair();
        layout();
        schedule();
      },
      destroy: () => {
        stopped = true;
        stoppedFeed = true;
        listeners3.delete(onDepth);
        window.removeEventListener("resize", layout);
        window.removeEventListener("scroll", layout, { capture: true });
        if (pollTimer)
          clearInterval(pollTimer);
        if (fallbackTimer)
          clearTimeout(fallbackTimer);
        if (layoutTimer)
          clearInterval(layoutTimer);
        closeSocket();
        restorePaneStyles();
        splitterStyle.remove();
        host.remove();
      },
      describe: () => {
        const depth = latest2 ?? restDepth2;
        const rows = depth ? Math.min(depth.a.length, perSide) + Math.min(depth.b.length, perSide) : 0;
        const sample = sellRows[Math.max(0, perSide - 1)]?.el.textContent?.trim().replace(/\s+/g, " ") ?? "";
        return { adapter: "okx:converted-book", rows, sample: sample ? [sample] : [] };
      }
    };
  }

  // src/lib/lbank.ts
  var NATIVE_ROW_H = 20;
  var TAB_H = 44;
  var OPS_H = 44;
  var HEAD_H = 26;
  var MID_H3 = 53;
  var FOOTER_H3 = 30;
  var BOTTOM_PAD = 8;
  var MAX_ROWS3 = 24;
  var MAX_REST_LEVELS = 50;
  var MIN_PANEL_WIDTH2 = 240;
  var MAX_PANEL_WIDTH = 320;
  var MIN_CHART_WIDTH2 = 282;
  var FALLBACK_DELAY_MS2 = 3000;
  var POLL_INTERVAL_MS3 = 1500;
  var REST_URL2 = "https://api.lbkex.com/v2/depth.do";
  var SELL_COLOR3 = "#db426b";
  var BUY_COLOR3 = "#00ad7f";
  var GOLD3 = "#ead05a";
  var MUTED2 = "#767980";
  var BORDER = "#18191b";
  var PROC_BUY = "rgba(0, 173, 127, 0.12)";
  var PROC_SELL = "rgba(246, 70, 93, 0.12)";
  var TAG_BUY = "#0d241d";
  var TAG_SELL = "#29151a";
  var installed2 = false;
  var latest3 = null;
  var restDepth3 = null;
  var listeners4 = new Set;
  var workerAsks = [];
  var workerBids = [];
  function num3(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  function textNum(value) {
    return parseNumber(typeof value === "string" || typeof value === "number" ? value : null) ?? 0;
  }
  function detectSide(rows) {
    const first = rows[0];
    const last = rows[rows.length - 1];
    const firstSum = textNum(first?.sum);
    const lastSum = textNum(last?.sum);
    if (firstSum > lastSum)
      return "ask";
    if (lastSum > firstSum)
      return "bid";
    const mid = nativeMidPrice();
    if (mid > 0) {
      const firstPrice = textNum(first?.price);
      const lastPrice = textNum(last?.price);
      if (Math.min(firstPrice, lastPrice) > mid)
        return "ask";
      if (Math.max(firstPrice, lastPrice) < mid)
        return "bid";
    }
    return "ask";
  }
  function workerRowsToLevels(rows) {
    if (!Array.isArray(rows))
      return [];
    const levels = [];
    for (const row of rows) {
      if (!row || typeof row !== "object")
        continue;
      const price = textNum(row.price);
      const qty = textNum(row.amount);
      const ratio = num3(row.ratio);
      if (!(price > 0) || !(qty > 0))
        continue;
      levels.push([String(price), String(qty), ratio]);
    }
    return levels;
  }
  function publishWorker() {
    if (!workerAsks.length || !workerBids.length)
      return;
    latest3 = { a: workerAsks, b: workerBids, at: Date.now(), source: "worker" };
    restDepth3 = null;
    for (const listener of listeners4)
      listener();
  }
  function resetWorkerBook() {
    workerAsks = [];
    workerBids = [];
  }
  function installLbankDepthHook() {
    if (installed2)
      return;
    if (typeof Worker === "undefined")
      return;
    installed2 = true;
    try {
      const proto = Worker.prototype;
      const original = proto.postMessage;
      if (typeof original !== "function")
        return;
      proto.postMessage = function patched(message, ...rest) {
        try {
          const payload = message;
          if (payload && payload.type === "RENDER" && Array.isArray(payload.data?.rows)) {
            const rows = payload.data.rows;
            const levels = workerRowsToLevels(rows);
            if (levels.length) {
              const side = detectSide(rows);
              if (side === "ask") {
                workerAsks = levels.slice().reverse();
              } else {
                workerBids = levels.slice();
              }
              publishWorker();
            }
          }
        } catch {}
        return original.apply(this, [message, ...rest]);
      };
    } catch {}
  }
  var CSS3 = `
:host { all: initial; display: block; height: 100%; }
.panel {
  box-sizing: border-box;
  display: flex; flex-direction: column;
  width: 100%; height: 100%;
  background: #000000; color: #ffffff;
  font: 12px/1.2 "HarmonyOS Sans", Inter, -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
  overflow: hidden; user-select: none;
}
.tabs {
  box-sizing: border-box; flex: none;
  display: flex; align-items: stretch; gap: 16px;
  height: ${TAB_H}px; padding: 0 16px;
  border-bottom: 1px solid ${BORDER};
}
.tab {
  position: relative;
  display: flex; align-items: center;
  font-size: 14px; font-weight: 500;
  color: ${MUTED2};
}
.tab.active { color: #ffffff; }
.tab.active::after {
  content: ''; position: absolute; left: 0; right: 0; bottom: 0;
  height: 2px; background: #ffffff;
}
.tab.muted { cursor: default; pointer-events: none; }
.ops {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center; gap: 8px;
  height: ${OPS_H}px; padding: 0 16px;
}
.ops .pair { color: #ffffff; font-size: 12px; }
.ops .status { color: ${MUTED2}; font-size: 12px; }
.ops .spacer { flex: 1; }
.icon {
  all: unset; cursor: pointer; padding: 0 3px;
  color: ${MUTED2}; font-size: 13px; line-height: 1;
}
.icon:hover { color: #ffffff; }
.head {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center;
  height: ${HEAD_H}px; padding: 6px 16px;
  color: ${MUTED2}; font-size: 12px; line-height: 14px;
}
.head span:nth-child(1) { width: 69px; margin-right: 4px; }
.head span:nth-child(2) { flex: 1; }
.head span:nth-child(3) { width: 78px; margin-left: 6px; text-align: right; }
.rows {
  display: flex; flex-direction: column;
  flex: 1 1 auto; min-height: 0; overflow: hidden;
}
.sells, .buys { display: flex; flex-direction: column; flex: 0 0 auto; }
.row {
  position: relative; box-sizing: border-box;
  flex: 0 0 ${NATIVE_ROW_H}px; height: ${NATIVE_ROW_H}px;
  display: grid; grid-template-columns: 112px 78px 1fr;
  align-items: center; padding: 0 16px; overflow: hidden;
  font-size: 12px; line-height: ${NATIVE_ROW_H}px;
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.row .depth {
  position: absolute; right: 0; top: 0; height: 100%;
  z-index: 0; transition: width 0.15s ease-out;
}
.row.sell .depth { background: ${PROC_SELL}; }
.row.buy .depth { background: ${PROC_BUY}; }
.row .v { position: relative; z-index: 1; overflow: hidden; text-overflow: ellipsis; }
.row .v.price { color: var(--tc-price, ${GOLD3}); }
.row .v.qty { color: #ffffff; text-align: right; }
.row .v.total { color: var(--tc-volume, ${GOLD3}); text-align: right; }
.mid {
  box-sizing: border-box; flex: none;
  display: flex; align-items: center; gap: 8px;
  height: ${MID_H3}px; padding: 0 16px;
  font-variant-numeric: tabular-nums;
}
.mid .arrow {
  width: 0; height: 0; flex: none;
  border-left: 5px solid transparent; border-right: 5px solid transparent;
}
.mid.down .arrow { border-top: 8px solid ${SELL_COLOR3}; }
.mid.up .arrow { border-bottom: 8px solid ${BUY_COLOR3}; }
.mid .cur { font-size: 20px; font-weight: 500; line-height: 23px; }
.mid.down .cur { color: ${SELL_COLOR3}; }
.mid.up .cur { color: ${BUY_COLOR3}; }
.mid .meta {
  margin-left: auto; flex: none;
  display: flex; flex-direction: column; align-items: flex-end; gap: 1px;
}
.mid .approx { color: ${MUTED2}; font-size: 12px; line-height: 14px; }
.mid .rate { color: ${MUTED2}; font-size: 11px; line-height: 13px; white-space: nowrap; }
.foot {
  box-sizing: border-box; flex: none;
  height: ${FOOTER_H3}px; padding: 10px 16px 0;
}
.ratio { display: flex; align-items: center; height: 20px; }
.ratio .label {
  width: 20px; height: 20px; flex: none;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px;
}
.ratio .label.buy { background: ${TAG_BUY}; color: ${BUY_COLOR3}; }
.ratio .label.sell { background: ${TAG_SELL}; color: ${SELL_COLOR3}; }
.ratio .bars { flex: 1; display: flex; align-items: center; height: 20px; }
.ratio .bar {
  position: relative; height: 20px;
  display: flex; align-items: center; overflow: hidden;
  font-size: 12px; font-variant-numeric: tabular-nums;
}
.ratio .bar.buy { padding-left: 6px; background: rgba(0, 173, 127, 0.20); color: ${BUY_COLOR3}; }
.ratio .bar.sell { padding: 0 6px; justify-content: flex-end; background: rgba(219, 66, 107, 0.20); color: ${SELL_COLOR3}; }
`;
  function lbankPriceText(value, config) {
    const full = formatIdr(value, { mode: "full", prefix: config.prefix, precision: "price" });
    const compact = formatIdr(value, { mode: "compact", prefix: config.prefix });
    if (config.priceMode === "compact")
      return compact;
    if (config.priceMode === "auto")
      return full.length <= 15 ? full : compact;
    return config.fit && full.length > 15 ? compact : full;
  }
  function lbankVolumeText(value, config) {
    const full = formatIdr(value, { mode: "full", prefix: config.prefix });
    const compact = formatIdr(value, { mode: "compact", compactDecimals: 2, prefix: config.prefix });
    if (config.volumeMode === "compact")
      return compact;
    if (config.volumeMode === "auto")
      return full.length <= 11 ? full : compact;
    return config.fit && full.length > 11 ? compact : full;
  }
  var plainUsdt3 = (value) => {
    const fixed = Math.abs(value) >= 1;
    return value.toLocaleString("en-US", {
      minimumFractionDigits: fixed ? 2 : 0,
      maximumFractionDigits: fixed ? 2 : 8
    });
  };
  function nativeMidPrice() {
    const el = document.querySelector("#orderbook_container .symbol-price .last-price");
    const value = parseNumber(el?.textContent ?? "");
    return value && value > 0 ? value : 0;
  }
  function nativeMidUp() {
    const el = document.querySelector("#orderbook_container .symbol-price .last-price");
    if (!el)
      return null;
    const cls = typeof el.className === "string" ? el.className : "";
    const tokens = cls.split(/\s+/);
    if (tokens.includes("up"))
      return true;
    if (tokens.includes("down"))
      return false;
    return null;
  }
  function ratioFromLevels(depth) {
    const ask = depth.a.slice(0, 20).reduce((sum, [, qty]) => sum + num3(qty), 0);
    const bid = depth.b.slice(0, 20).reduce((sum, [, qty]) => sum + num3(qty), 0);
    if (ask === 0 && bid === 0)
      return 50;
    return Math.max(1, Math.min(99, Math.round(bid / (ask + bid) * 100)));
  }
  function convertSide3(levels, rate, side, limit, config) {
    const top = levels.slice(0, Math.max(1, limit));
    const totalQty = top.reduce((sum, [, qty]) => sum + num3(qty), 0);
    let cumulative = 0;
    const rows = top.map(([priceRaw, qtyRaw, ratio]) => {
      const price = num3(priceRaw);
      const qty = num3(qtyRaw);
      const priceIdr = price * rate;
      const levelIdr = qty * priceIdr;
      cumulative += levelIdr;
      return {
        price: lbankPriceText(priceIdr, config),
        qty: lbankVolumeText(levelIdr, config),
        total: lbankVolumeText(cumulative, config),
        pct: ratio !== undefined && Number.isFinite(ratio) && ratio > 0 ? Math.min(100, ratio * 100) : totalQty > 0 ? Math.min(100, qty / totalQty * 100) : 0
      };
    });
    return side === "sell" ? rows.reverse() : rows;
  }
  function mountLbankBook(options) {
    const host = document.createElement("section");
    host.id = "tradecat-book-host";
    host.className = "trading_block horizontal";
    host.setAttribute("data-tradecat-block", "book");
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS3;
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
    <div class="tabs">
      <span class="tab active">Converted IDR</span>
      <span class="tab muted" title="Use the native panel for recent trades">Trades</span>
    </div>
    <div class="ops">
      <span class="pair">—</span>
      <span class="status">waiting…</span>
      <span class="spacer"></span>
      <button class="icon" data-act="refresh" title="Refresh depth">↻</button>
    </div>
    <div class="head"><span>Price (IDR)</span><span>Qty (IDR)</span><span>Total (IDR)</span></div>
    <div class="rows">
      <div class="sells"></div>
      <div class="mid down">
        <span class="arrow"></span>
        <span class="cur">—</span>
        <span class="meta"><span class="approx"></span><span class="rate"></span></span>
      </div>
      <div class="buys"></div>
    </div>
    <div class="foot">
      <div class="ratio">
        <span class="label buy">B</span>
        <div class="bars"><div class="bar buy"><span class="buy-pct">50%</span></div><div class="bar sell"><span class="sell-pct">50%</span></div></div>
        <span class="label sell">S</span>
      </div>
    </div>`;
    shadow.append(style, panel);
    const $ = (selector) => panel.querySelector(selector);
    const pairEl = $(".ops .pair");
    const statusEl = $(".ops .status");
    const rateEl = $(".mid .rate");
    const sellEl = $(".sells");
    const buyEl = $(".buys");
    const midEl = $(".mid");
    const footEl = $(".foot");
    const curEl = $(".mid .cur");
    const approxEl = $(".mid .approx");
    const buyBarEl = $(".ratio .bar.buy");
    const sellBarEl = $(".ratio .bar.sell");
    const buyPctEl = $(".ratio .buy-pct");
    const sellPctEl = $(".ratio .sell-pct");
    const sellRows = Array.from({ length: MAX_ROWS3 }, () => makeRow("sell"));
    const buyRows = Array.from({ length: MAX_ROWS3 }, () => makeRow("buy"));
    sellEl.append(...sellRows.map((row) => row.el));
    buyEl.append(...buyRows.map((row) => row.el));
    let stopped = false;
    let scheduled = false;
    let pollTimer = null;
    let fallbackTimer = null;
    let layoutTimer = null;
    let base = "";
    let quote = "";
    let perSide = 10;
    let lastMid = 0;
    let layoutBook = null;
    let bookNaturalWidth = 0;
    let bookOriginalFlex = "";
    let panelWidth = 0;
    function makeRow(kind) {
      const el = document.createElement("div");
      el.className = `row ${kind}`;
      const depth = document.createElement("div");
      depth.className = "depth";
      const price = document.createElement("span");
      price.className = "v price";
      const qty = document.createElement("span");
      qty.className = "v qty";
      const total = document.createElement("span");
      total.className = "v total";
      el.append(depth, price, qty, total);
      return { el, depth, price, qty, total };
    }
    const setRatio = (buyPct) => {
      const sellPct = 100 - buyPct;
      buyBarEl.style.flex = `${buyPct} 1 0%`;
      sellBarEl.style.flex = `${sellPct} 1 0%`;
      buyPctEl.textContent = `${buyPct}%`;
      sellPctEl.textContent = `${sellPct}%`;
    };
    const writeSide = (rows, converted) => {
      rows.forEach((row, index) => {
        const data = index < perSide ? converted[index] : undefined;
        if (!data) {
          row.el.style.display = "none";
          return;
        }
        row.el.style.display = "grid";
        row.price.textContent = data.price;
        row.qty.textContent = data.qty;
        row.total.textContent = data.total;
        row.depth.style.width = `${data.pct}%`;
        row.el.title = `${data.price} · ${data.qty} · ${data.total}`;
      });
    };
    const render = () => {
      if (stopped)
        return;
      const depth = latest3 ?? restDepth3;
      const rate = currentRate().rate;
      const config = options.getConfig();
      panel.style.setProperty("--tc-price", config.priceColor || GOLD3);
      panel.style.setProperty("--tc-volume", config.volumeColor || GOLD3);
      pairEl.textContent = base && quote ? `${base}/${quote}` : "—";
      rateEl.textContent = rate > 0 ? `1 USDT = ${formatIdr(rate, { mode: "full", prefix: "Rp. " })}` : "rate not set";
      statusEl.textContent = latest3 ? "live worker" : restDepth3 ? "rest poll" : "waiting…";
      if (!depth || rate <= 0) {
        for (const row of [...sellRows, ...buyRows])
          row.el.style.display = "none";
        curEl.textContent = "—";
        approxEl.textContent = "";
        setRatio(50);
        return;
      }
      writeSide(sellRows, convertSide3(depth.a, rate, "sell", perSide, config));
      writeSide(buyRows, convertSide3(depth.b, rate, "buy", perSide, config));
      setRatio(ratioFromLevels(depth));
      const nativeMid = nativeMidPrice();
      const bestAsk = num3(depth.a[0]?.[0]);
      const bestBid = num3(depth.b[0]?.[0]);
      const midUsdt = nativeMid || (bestAsk && bestBid ? (bestAsk + bestBid) / 2 : bestAsk || bestBid);
      const nativeUp = nativeMidUp();
      const up = nativeUp === null ? midUsdt >= lastMid : nativeUp;
      if (midUsdt > 0)
        lastMid = midUsdt;
      midEl.classList.toggle("up", up);
      midEl.classList.toggle("down", !up);
      curEl.textContent = midUsdt > 0 ? lbankPriceText(midUsdt * rate, config) : "—";
      approxEl.textContent = midUsdt > 0 ? `≈ ${plainUsdt3(midUsdt)} USDT` : "";
    };
    const schedule = () => {
      if (scheduled || stopped)
        return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        render();
      });
    };
    const stopPolling = () => {
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (fallbackTimer) {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
      }
    };
    const onDepth = () => {
      if (latest3)
        stopPolling();
      schedule();
    };
    const loadRest = async () => {
      if (stopped || !base || !quote || latest3)
        return;
      try {
        const symbol = `${base}_${quote}`.toLowerCase();
        const body = await requestJson(`${REST_URL2}?symbol=${encodeURIComponent(symbol)}&size=${MAX_REST_LEVELS}`, 1e4);
        if (String(body?.result) !== "true" || latest3)
          return;
        const asks = Array.isArray(body?.data?.asks) ? body.data.asks : [];
        const bids = Array.isArray(body?.data?.bids) ? body.data.bids : [];
        const a = asks.map((row) => Array.isArray(row) ? [String(row[0]), String(row[1])] : null).filter((row) => row !== null && num3(row[0]) > 0 && num3(row[1]) > 0);
        const b = bids.map((row) => Array.isArray(row) ? [String(row[0]), String(row[1])] : null).filter((row) => row !== null && num3(row[0]) > 0 && num3(row[1]) > 0);
        if (!a.length && !b.length)
          return;
        restDepth3 = { a, b, at: Date.now(), source: "rest" };
        schedule();
      } catch {}
    };
    const startFallback = () => {
      if (pollTimer || latest3 || stopped)
        return;
      loadRest();
      pollTimer = setInterval(() => {
        if (!latest3)
          loadRest();
      }, POLL_INTERVAL_MS3);
    };
    const restoreBook = () => {
      if (!layoutBook)
        return;
      if (layoutBook.isConnected)
        layoutBook.style.flex = bookOriginalFlex;
      layoutBook = null;
      bookNaturalWidth = 0;
      bookOriginalFlex = "";
    };
    const hidePanel = () => {
      host.style.display = "none";
      restoreBook();
    };
    const otherBlocksMinWidth = (row, book) => {
      let total = 0;
      for (const child of Array.from(row.children)) {
        if (!(child instanceof HTMLElement) || child === book || child === host)
          continue;
        if (getComputedStyle(child).display === "none")
          continue;
        const min = parseFloat(getComputedStyle(child).minWidth);
        total += Number.isFinite(min) ? min : 0;
      }
      return total;
    };
    const applyLayout = () => {
      const book = document.querySelector('[data-block-id="order-book"]');
      const row = book?.parentElement ?? null;
      if (!book || !row) {
        hidePanel();
        return false;
      }
      if (book !== layoutBook) {
        restoreBook();
        layoutBook = book;
        bookOriginalFlex = book.style.flex;
        const attached = host.isConnected;
        const previousDisplay = host.style.display;
        if (attached)
          host.style.display = "none";
        bookNaturalWidth = book.getBoundingClientRect().width;
        if (attached)
          host.style.display = previousDisplay;
      }
      if (!(bookNaturalWidth > 0))
        bookNaturalWidth = book.getBoundingClientRect().width;
      if (!(bookNaturalWidth > 0)) {
        hidePanel();
        return false;
      }
      const rowWidth = row.clientWidth;
      const chart = document.querySelector('[data-block-id="chart"]');
      const nestedChart = chart && chart.parentElement !== row ? MIN_CHART_WIDTH2 : 0;
      const othersMin = Math.max(MIN_CHART_WIDTH2, otherBlocksMinWidth(row, book) + nestedChart);
      const panelWant = Math.max(MIN_PANEL_WIDTH2, Math.min(MAX_PANEL_WIDTH, bookNaturalWidth));
      const needed = othersMin + panelWant + bookNaturalWidth + 8;
      if (rowWidth < needed) {
        hidePanel();
        return false;
      }
      panelWidth = Math.min(panelWant, rowWidth - othersMin - bookNaturalWidth - 8);
      if (panelWidth < MIN_PANEL_WIDTH2) {
        hidePanel();
        return false;
      }
      const bookFlex = `0 0 ${Math.round(bookNaturalWidth)}px`;
      if (book.style.flex !== bookFlex)
        book.style.flex = bookFlex;
      host.style.flex = `0 0 ${Math.round(panelWidth)}px`;
      host.style.minWidth = `${MIN_PANEL_WIDTH2}px`;
      host.style.minHeight = "0";
      host.style.display = "";
      if (host.parentElement !== row || host.previousElementSibling !== book) {
        book.after(host);
      }
      return true;
    };
    const updateRowCount = () => {
      const ask = document.querySelector("#orderbook_container .orderlist.asks canvas");
      const bid = document.querySelector("#orderbook_container .orderlist.bids canvas");
      const askRect = ask?.getBoundingClientRect() ?? null;
      const bidRect = bid?.getBoundingClientRect() ?? null;
      const nativeRows = askRect ? Math.max(1, Math.round(askRect.height / NATIVE_ROW_H)) : 10;
      let midHeight = MID_H3;
      let bottomPad = BOTTOM_PAD;
      if (askRect && bidRect) {
        const gap = bidRect.top - askRect.bottom;
        if (gap > 20 && gap < 80)
          midHeight = gap;
      }
      const ratioBar = document.querySelector(".orderbook_buy_sell_ratio");
      const book = document.querySelector('[data-block-id="order-book"]');
      const ratioRect = ratioBar?.getBoundingClientRect() ?? null;
      const bookRect = book?.getBoundingClientRect() ?? null;
      if (ratioRect && bookRect)
        bottomPad = Math.max(0, bookRect.bottom - ratioRect.bottom);
      midEl.style.height = `${midHeight}px`;
      footEl.style.marginBottom = `${bottomPad}px`;
      const available = host.getBoundingClientRect().height;
      const fit = Math.max(1, Math.round((available - TAB_H - OPS_H - HEAD_H - FOOTER_H3 - midHeight - bottomPad) / (NATIVE_ROW_H * 2)));
      perSide = Math.max(1, Math.min(MAX_ROWS3, nativeRows, fit));
    };
    const layout = () => {
      if (stopped)
        return;
      if (!applyLayout())
        return;
      updateRowCount();
      render();
    };
    const syncPair = () => {
      const pair = currentPair();
      if (!pair) {
        host.style.display = "none";
        base = "";
        quote = "";
        latest3 = null;
        restDepth3 = null;
        resetWorkerBook();
        stopPolling();
        return;
      }
      if (pair.base === base && pair.quote === quote)
        return;
      base = pair.base;
      quote = pair.quote;
      latest3 = null;
      restDepth3 = null;
      lastMid = 0;
      resetWorkerBook();
      stopPolling();
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS2);
      schedule();
    };
    panel.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target)
        return;
      const action = target.dataset["act"];
      if (action === "refresh") {
        latest3 = null;
        restDepth3 = null;
        resetWorkerBook();
        stopPolling();
        loadRest();
        fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS2);
        schedule();
      }
    });
    const mount = () => {
      if (!document.body) {
        requestAnimationFrame(mount);
        return;
      }
      document.body.appendChild(host);
      syncPair();
      layout();
      listeners4.add(onDepth);
      window.addEventListener("resize", layout, { passive: true });
      window.addEventListener("scroll", layout, { passive: true, capture: true });
      layoutTimer = setInterval(layout, 600);
      fallbackTimer = setTimeout(startFallback, FALLBACK_DELAY_MS2);
      schedule();
    };
    mount();
    return {
      refresh: () => {
        syncPair();
        layout();
        schedule();
      },
      destroy: () => {
        stopped = true;
        listeners4.delete(onDepth);
        window.removeEventListener("resize", layout);
        window.removeEventListener("scroll", layout, { capture: true });
        stopPolling();
        if (layoutTimer)
          clearInterval(layoutTimer);
        restoreBook();
        host.remove();
      },
      describe: () => {
        const depth = latest3 ?? restDepth3;
        const rows = depth ? Math.min(depth.a.length, perSide) + Math.min(depth.b.length, perSide) : 0;
        const sample = sellRows[Math.max(0, perSide - 1)]?.el.textContent?.trim().replace(/\s+/g, " ") ?? "";
        return { adapter: "lbank:converted-book", rows, sample: sample ? [sample] : [] };
      }
    };
  }

  // src/lib/simple.ts
  var POS_KEY2 = "ui.simple.pos";
  var COLLAPSE_KEY2 = "ui.simple.collapsed";
  var FEE_TTL = 10 * 60 * 1000;
  var TICKER_MS = 15000;
  var CSS4 = `
:host { all: initial; }
.panel {
  position: fixed;
  z-index: 2147482999;
  min-width: 232px;
  max-width: 320px;
  font: 12px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #e6edf3;
  background: rgba(13, 17, 23, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
  overflow: hidden;
  user-select: none;
}
.panel.pos-bottom-left { left: 14px; bottom: 14px; }
.panel.pos-bottom-right { right: 14px; bottom: 14px; }
.panel.pos-top-left { left: 14px; top: 70px; }
.panel.pos-top-right { right: 14px; top: 70px; }
.head { display: flex; align-items: center; gap: 4px; padding: 6px 8px; cursor: move; background: rgba(255, 255, 255, 0.04); }
.coin { font-weight: 700; letter-spacing: 0.02em; }
.quote { color: #8b949e; font-size: 11px; }
.grow { flex: 1; }
.icon { all: unset; cursor: pointer; padding: 0 4px; border-radius: 4px; color: #8b949e; font-size: 13px; line-height: 1; }
.icon:hover { color: #e6edf3; background: rgba(255, 255, 255, 0.08); }
.body { padding: 8px; display: flex; flex-direction: column; gap: 5px; }
.panel[data-collapsed="true"] .body { display: none; }
.line { display: grid; grid-template-columns: auto 1fr; align-items: baseline; gap: 8px; }
.line .k { color: #8b949e; font-size: 11px; white-space: nowrap; }
.line .v {
  text-align: right; font-weight: 600; font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere; white-space: normal;
}
.line .v.price { color: #e6edf3; }
.line .v.margin, .line .v.fee { color: #ead05a; }
.line .v.net { color: #c9d1d9; font-weight: 600; }
.hint { color: #d29922; font-size: 10px; line-height: 1.35; }
.hint:empty { display: none; }
.foot { display: flex; gap: 6px; align-items: center; font-size: 10px; color: #6e7681; }
.foot .retry { all: unset; cursor: pointer; color: #58a6ff; margin-left: auto; }
`;
  var feeKey = (coin) => `indodax.fee.v2.${coin}`;
  function parseFeePage(html) {
    if (typeof DOMParser !== "function")
      return { network: null, fee: null, needsLogin: false, at: Date.now() };
    const doc = new DOMParser().parseFromString(html, "text/html");
    const feeNode = doc.querySelector("#withdraw_fee_value");
    const netNode = doc.querySelector("#withdraw_network");
    const network = (netNode?.selectedOptions?.[0]?.textContent ?? netNode?.value ?? netNode?.textContent ?? "").trim() || null;
    const feeText = (feeNode?.textContent ?? "").replace(/\s+/g, " ").trim();
    const amount = feeText.includes(",") ? feeText.replace(/\./g, "").replace(",", ".") : feeText;
    const fee = amount ? parseNumber(amount) : null;
    return { network, fee, needsLogin: !feeNode, at: Date.now() };
  }
  async function fetchFeePage(coin) {
    if (typeof fetch === "function" && /(^|\.)indodax\.com$/.test(location.hostname)) {
      try {
        const response = await fetch(`/finance/${encodeURIComponent(coin)}`, { credentials: "same-origin" });
        if (response.ok)
          return response.text();
      } catch {}
    }
    return requestText(`https://indodax.com/finance/${encodeURIComponent(coin)}`, 15000);
  }
  async function readFee(coin, force) {
    const cached = getStored(feeKey(coin), null);
    if (!force && cached && Date.now() - cached.at < FEE_TTL)
      return cached;
    try {
      const html = await fetchFeePage(coin);
      const info = parseFeePage(html);
      setStored(feeKey(coin), info);
      return info;
    } catch (error) {
      log("indodax finance failed", error);
      return cached ?? { network: null, fee: null, needsLogin: true, at: Date.now() };
    }
  }
  function mountSimpleHud(options) {
    const host = document.createElement("div");
    host.id = "tradecat-simple-host";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS4;
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
    <div class="head">
      <span class="coin">—</span>
      <span class="quote"></span>
      <span class="grow"></span>
      <button class="icon" data-act="refresh" title="Refresh fee">↻</button>
      <button class="icon" data-act="collapse" title="Collapse">−</button>
    </div>
    <div class="body">
      <div class="line"><span class="k">Harga</span><span class="v price">—</span></div>
      <div class="line"><span class="k">Selisih 1%</span><span class="v margin">—</span></div>
      <div class="line"><span class="k">Network</span><span class="v net">—</span></div>
      <div class="line"><span class="k">Fee =</span><span class="v fee">—</span></div>
      <div class="hint"></div>
    </div>
    <div class="foot"><span class="status"></span><button class="retry" data-act="refresh">retry</button></div>`;
    shadow.append(style, panel);
    const $ = (selector) => panel.querySelector(selector);
    const coinEl = $(".coin");
    const quoteEl = $(".quote");
    const priceEl = $(".v.price");
    const marginEl = $(".v.margin");
    const feeEl = $(".v.fee");
    const netEl = $(".v.net");
    const hintEl = $(".hint");
    const statusEl = $(".status");
    let base = "";
    let quote = "";
    let ticker = { last: null, ask: null };
    let feeInfo = null;
    let stopped = false;
    let timer = null;
    const applyPosition = () => {
      const saved = getStored(POS_KEY2, null);
      panel.classList.remove("pos-bottom-left", "pos-bottom-right", "pos-top-left", "pos-top-right");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        panel.style.left = `${saved.left}px`;
        panel.style.top = `${saved.top}px`;
        panel.style.right = "auto";
        panel.style.bottom = "auto";
        return;
      }
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
      panel.style.bottom = "";
      panel.classList.add(`pos-${options.getConfig().position || "bottom-left"}`);
    };
    const toIdr = (value) => {
      if (value == null)
        return 0;
      if (quote === "IDR")
        return value;
      if (quote === "USDT")
        return value * currentRate().rate;
      return 0;
    };
    const render = () => {
      coinEl.textContent = base || "—";
      quoteEl.textContent = quote ? `/${quote}` : "";
      const price = toIdr(ticker.last);
      priceEl.textContent = price > 0 ? formatIdr(price, { prefix: "Rp. " }) : "—";
      priceEl.title = ticker.last != null && quote !== "IDR" ? `last ${ticker.last} ${quote}` : "";
      const ask = ticker.ask ?? ticker.last;
      const margin = toIdr(ask);
      marginEl.textContent = margin > 0 ? formatIdr(margin * 0.01, { prefix: "Rp. " }) : "—";
      const coinPrice = toIdr(ticker.last);
      if (feeInfo?.fee != null) {
        netEl.textContent = feeInfo.network ?? "—";
        netEl.title = feeInfo.network ?? "";
        const rupiah = coinPrice > 0 ? feeInfo.fee * coinPrice : 0;
        const coinText = `${feeInfo.fee.toLocaleString("id-ID", { maximumFractionDigits: 8 })} ${base}`;
        feeEl.textContent = rupiah > 0 ? formatIdr(rupiah, { prefix: "Rp. " }) : "—";
        feeEl.title = rupiah > 0 ? `${coinText} × ${formatIdr(coinPrice, { prefix: "Rp. " })} = ${formatIdr(rupiah, { prefix: "Rp. " })}` : coinText;
        hintEl.textContent = "";
      } else if (feeInfo?.needsLogin) {
        netEl.textContent = "—";
        netEl.title = "";
        feeEl.textContent = "—";
        hintEl.textContent = "Login untuk memuat fee penarikan (halaman finance).";
      } else {
        netEl.textContent = "—";
        netEl.title = "";
        feeEl.textContent = "—";
        hintEl.textContent = feeInfo ? "Fee tidak tersedia untuk koin ini." : "Memuat fee…";
      }
      statusEl.textContent = ticker.last ? `api · ${new Date().toLocaleTimeString()}` : "memuat harga…";
    };
    const loadTicker = async () => {
      if (!base || stopped)
        return;
      try {
        const body = await requestJson(`https://indodax.com/api/ticker/${base}_${quote}`.toLowerCase(), 1e4);
        const raw = body?.ticker ?? body;
        ticker = {
          last: parseNumber(raw?.last ?? raw?.lastPrice),
          ask: parseNumber(raw?.sell ?? raw?.ask)
        };
        render();
      } catch (error) {
        log("indodax ticker failed", error);
        statusEl.textContent = "harga tidak tersedia";
      }
    };
    const loadFee = async (force) => {
      if (!base)
        return;
      feeInfo = await readFee(base, force);
      render();
    };
    const syncPair = () => {
      const pair = currentPair();
      if (!pair) {
        host.style.display = "none";
        return;
      }
      host.style.display = "";
      if (pair.base === base && pair.quote === quote)
        return;
      base = pair.base;
      quote = pair.quote;
      ticker = { last: null, ask: null };
      feeInfo = null;
      render();
      loadTicker();
      loadFee(false);
    };
    const schedule = () => {
      if (timer)
        clearInterval(timer);
      timer = setInterval(() => {
        if (document.hidden)
          return;
        loadTicker();
      }, TICKER_MS);
    };
    panel.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target)
        return;
      const action = target.dataset["act"];
      if (action === "refresh") {
        loadTicker();
        loadFee(true);
      }
      if (action === "collapse") {
        const collapsed = panel.dataset["collapsed"] !== "true";
        panel.dataset["collapsed"] = String(collapsed);
        target.textContent = collapsed ? "+" : "−";
        setStored(COLLAPSE_KEY2, collapsed);
      }
    });
    const head = $(".head");
    let drag = null;
    head.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-act]"))
        return;
      const rect = panel.getBoundingClientRect();
      drag = { startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
      head.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    head.addEventListener("pointermove", (event) => {
      if (!drag)
        return;
      const left = Math.max(0, Math.min(window.innerWidth - 80, drag.left + event.clientX - drag.startX));
      const top = Math.max(0, Math.min(window.innerHeight - 40, drag.top + event.clientY - drag.startY));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.right = "auto";
      panel.style.bottom = "auto";
    });
    head.addEventListener("pointerup", (event) => {
      if (!drag)
        return;
      const rect = panel.getBoundingClientRect();
      setStored(POS_KEY2, { left: Math.round(rect.left), top: Math.round(rect.top) });
      drag = null;
      try {
        head.releasePointerCapture(event.pointerId);
      } catch {}
    });
    const mount = () => {
      if (!document.body) {
        requestAnimationFrame(mount);
        return;
      }
      document.body.appendChild(host);
      applyPosition();
      if (getStored(COLLAPSE_KEY2, false)) {
        panel.dataset["collapsed"] = "true";
        $('[data-act="collapse"]').textContent = "+";
      }
      syncPair();
      schedule();
    };
    mount();
    return {
      refresh: () => {
        applyPosition();
        syncPair();
        loadTicker();
      },
      destroy: () => {
        stopped = true;
        if (timer)
          clearInterval(timer);
        host.remove();
      },
      describe: () => ({
        adapter: "indodax:simple",
        rows: ticker.last ? 1 : 0,
        sample: [`${base}/${quote} last=${ticker.last ?? "-"} fee=${feeInfo?.fee ?? "-"} net=${feeInfo?.network ?? "-"}`]
      })
    };
  }

  // src/lib/coininfo.ts
  var CACHE_TTL = 10 * 60 * 1000;
  var CACHE_PREFIX = "coininfo.v3";
  var cacheKey = (site, coin) => `${CACHE_PREFIX}.${site}.${coin}`;
  var num4 = (value) => {
    if (value === null || value === undefined || value === "")
      return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  function asBool(value, fallback = true) {
    if (typeof value === "boolean")
      return value;
    if (typeof value === "number")
      return value !== 0;
    if (typeof value === "string")
      return !/^(false|0|off|disabled?|no)$/i.test(value.trim());
    return fallback;
  }
  function listOf(value) {
    if (Array.isArray(value))
      return value;
    if (value && typeof value === "object")
      return Object.values(value);
    return [];
  }
  function chainNameOf(chain) {
    return String(chain?.chainName ?? chain?.chain ?? chain?.network ?? chain?.name ?? "").trim().toUpperCase();
  }
  function coinsDeposit(chains, fallback = true) {
    return chains.length ? chains.some((chain) => chain.deposit) : fallback;
  }
  function coinsWithdraw(chains, fallback = true) {
    return chains.length ? chains.some((chain) => chain.withdraw) : fallback;
  }
  function gateInfoFrom(feeBody, coin, chainsRaw) {
    const chains = [];
    const seen = new Set;
    const symbol = coin.toUpperCase();
    const entry = listOf(feeBody?.data?.list ?? feeBody?.list).find((row) => String(row?.coin ?? "").toUpperCase() === symbol);
    for (const raw of listOf(entry?.chains)) {
      const name = chainNameOf(raw);
      if (!name || seen.has(name))
        continue;
      seen.add(name);
      chains.push({
        name,
        deposit: !asBool(raw?.is_deposit_disabled, false),
        withdraw: !asBool(raw?.is_withdraw_disabled, false),
        depositDelayed: false,
        withdrawDelayed: false,
        fee: num4(raw?.withdraw_txfee ?? raw?.withdraw_fee),
        feePercent: num4(raw?.withdraw_fee_percent ?? raw?.withdraw_percent),
        minWithdraw: num4(raw?.withdraw_amount_mini ?? raw?.withdraw_min),
        maxWithdraw: num4(raw?.withdraw_amount_maxi ?? raw?.withdraw_max)
      });
    }
    for (const raw of listOf(chainsRaw)) {
      const name = chainNameOf(raw);
      if (!name || seen.has(name))
        continue;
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
        minWithdraw: num4(raw?.withdraw_amount_min ?? raw?.withdraw_min),
        maxWithdraw: num4(raw?.withdraw_amount_max ?? raw?.withdraw_max)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains),
      withdraw: coinsWithdraw(chains),
      chains,
      priceUsdt: null,
      source: "gate:getCoinsDepositWithdrawFee",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function mexcInfoFrom(body, coin) {
    const code = Number(body?.code);
    const message = String(body?.msg ?? body?.message ?? "");
    if (code === 401 || /log ?in/i.test(message)) {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "mexc:currency/v3 (login required)",
        updatedAt: Date.now(),
        needsLogin: true
      };
    }
    const data = body?.data ?? body;
    const chains = [];
    for (const raw of listOf(data?.chains ?? data?.networkList ?? data?.networks)) {
      const name = chainNameOf(raw);
      if (!name)
        continue;
      chains.push({
        name,
        deposit: asBool(raw?.enableDeposit ?? raw?.depositEnable ?? raw?.deposit_enable, true),
        withdraw: asBool(raw?.enableWithdraw ?? raw?.withdrawEnable ?? raw?.withdraw_enable, true),
        depositDelayed: asBool(raw?.depositDelayed ?? raw?.deposit_delayed, false),
        withdrawDelayed: asBool(raw?.withdrawDelayed ?? raw?.withdraw_delayed, false),
        fee: num4(raw?.withdrawFee ?? raw?.withdraw_fee ?? raw?.fee),
        feePercent: num4(raw?.withdrawFeePercent ?? raw?.withdrawPercent ?? raw?.withdraw_percent),
        minWithdraw: num4(raw?.withdrawMin ?? raw?.withdraw_min ?? raw?.minWithdraw),
        maxWithdraw: num4(raw?.withdrawMax ?? raw?.withdraw_max ?? raw?.maxWithdraw)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains, asBool(data?.enableDeposit, true)),
      withdraw: coinsWithdraw(chains, asBool(data?.enableWithdraw, true)),
      chains,
      priceUsdt: num4(data?.currencyPrice ?? data?.currency_price),
      source: "mexc:currency/v3",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function binanceInfoFrom(body, coin) {
    const rows = listOf(body?.data ?? body);
    const symbol = coin.toUpperCase();
    const entry = rows.find((row) => String(row?.coin ?? "").toUpperCase() === symbol);
    if (!entry) {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "binance:getNetworkCoinAll (coin not listed)",
        updatedAt: Date.now(),
        needsLogin: false
      };
    }
    const chains = [];
    for (const raw of listOf(entry?.networkList ?? entry?.networks)) {
      const name = String(raw?.network ?? raw?.networkDisplay ?? raw?.chain ?? "").trim().toUpperCase();
      if (!name)
        continue;
      chains.push({
        name,
        deposit: asBool(raw?.depositEnable ?? raw?.deposit_enable, true),
        withdraw: asBool(raw?.withdrawEnable ?? raw?.withdraw_enable, true),
        depositDelayed: asBool(raw?.depositDelayed ?? raw?.deposit_delayed, false),
        withdrawDelayed: asBool(raw?.withdrawDelayed ?? raw?.withdraw_delayed, false),
        fee: num4(raw?.withdrawFee ?? raw?.withdraw_fee),
        feePercent: null,
        minWithdraw: num4(raw?.withdrawMin ?? raw?.withdraw_min),
        maxWithdraw: num4(raw?.withdrawMax ?? raw?.withdraw_max)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains, asBool(entry?.depositAllEnable, true)),
      withdraw: coinsWithdraw(chains, asBool(entry?.withdrawAllEnable, true)),
      chains,
      priceUsdt: null,
      source: "binance:getNetworkCoinAll",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function kucoinInfoFrom(body, coin) {
    const code = String(body?.code ?? "");
    if (code !== "200000" && code !== "0" && body?.data == null) {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "kucoin:currencies (unavailable)",
        updatedAt: Date.now(),
        needsLogin: false,
        error: String(body?.msg ?? body?.message ?? "unexpected response")
      };
    }
    const data = body?.data ?? body;
    const chains = [];
    for (const raw of listOf(data?.chains ?? data?.networkList)) {
      const name = String(raw?.chainName ?? raw?.chain ?? raw?.network ?? "").trim().toUpperCase();
      if (!name)
        continue;
      chains.push({
        name,
        deposit: asBool(raw?.isDepositEnabled ?? raw?.depositEnabled, true),
        withdraw: asBool(raw?.isWithdrawEnabled ?? raw?.withdrawEnabled, true),
        depositDelayed: false,
        withdrawDelayed: false,
        fee: num4(raw?.withdrawMinFee ?? raw?.withdrawalMinFee ?? raw?.withdrawFee),
        feePercent: null,
        minWithdraw: num4(raw?.withdrawMinSize ?? raw?.withdrawalMinSize),
        maxWithdraw: num4(raw?.withdrawMaxSize ?? raw?.withdrawalMaxSize)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains, asBool(data?.isDepositEnabled, true)),
      withdraw: coinsWithdraw(chains, asBool(data?.isWithdrawEnabled, true)),
      chains,
      priceUsdt: null,
      source: "kucoin:currencies",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function bybitInfoFrom(body, coin) {
    const retCode = Number(body?.ret_code ?? body?.retCode ?? 0);
    const message = String(body?.ret_msg ?? body?.retMsg ?? body?.message ?? "");
    if (retCode !== 0 || /auth|login/i.test(message)) {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "bybit:coin-config (login required)",
        updatedAt: Date.now(),
        needsLogin: true
      };
    }
    const result = body?.result ?? body?.data ?? body;
    const rows = listOf(result?.rows ?? result?.list ?? result);
    const symbol = coin.toUpperCase();
    const entry = rows.find((row) => String(row?.coin ?? row?.currency ?? "").toUpperCase() === symbol) ?? rows[0];
    const chains = [];
    for (const raw of listOf(entry?.chains ?? entry?.networkList)) {
      const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? "").trim().toUpperCase();
      if (!name)
        continue;
      chains.push({
        name,
        deposit: asBool(raw?.chainDeposit ?? raw?.depositEnable, true),
        withdraw: asBool(raw?.chainWithdraw ?? raw?.withdrawEnable, true),
        depositDelayed: false,
        withdrawDelayed: false,
        fee: num4(raw?.withdrawFee ?? raw?.withdraw_fee),
        feePercent: null,
        minWithdraw: num4(raw?.withdrawMin ?? raw?.withdraw_min),
        maxWithdraw: num4(raw?.withdrawMax ?? raw?.withdraw_max)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains),
      withdraw: coinsWithdraw(chains),
      chains,
      priceUsdt: null,
      source: "bybit:coin-config",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function okxInfoFrom(body, coin) {
    const code = String(body?.code ?? "");
    const message = String(body?.msg ?? body?.message ?? "");
    if (code && code !== "0" || !Array.isArray(body?.data)) {
      if (code === "50103" || /access-key|login|auth/i.test(message)) {
        return {
          coin,
          deposit: true,
          withdraw: true,
          chains: [],
          priceUsdt: null,
          source: "okx:asset/currencies (login required)",
          updatedAt: Date.now(),
          needsLogin: true
        };
      }
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "okx:asset/currencies (unavailable)",
        updatedAt: Date.now(),
        needsLogin: false,
        error: message || "unexpected response"
      };
    }
    const symbol = coin.toUpperCase();
    const chains = [];
    const seen = new Set;
    for (const raw of listOf(body?.data)) {
      if (raw?.ccy && String(raw.ccy).toUpperCase() !== symbol)
        continue;
      const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? "").trim().toUpperCase();
      if (!name || seen.has(name))
        continue;
      seen.add(name);
      chains.push({
        name,
        deposit: asBool(raw?.canDep ?? raw?.depositEnable, true),
        withdraw: asBool(raw?.canWd ?? raw?.withdrawEnable, true),
        depositDelayed: false,
        withdrawDelayed: false,
        fee: num4(raw?.fee ?? raw?.withdrawFee),
        feePercent: null,
        minWithdraw: num4(raw?.minWd ?? raw?.withdrawMin),
        maxWithdraw: num4(raw?.maxWd ?? raw?.withdrawMax)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains),
      withdraw: coinsWithdraw(chains),
      chains,
      priceUsdt: null,
      source: "okx:asset/currencies",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function bitgetInfoFrom(body, coin) {
    const code = String(body?.code ?? "");
    if (code && code !== "00000" && code !== "0") {
      return {
        coin,
        deposit: true,
        withdraw: true,
        chains: [],
        priceUsdt: null,
        source: "bitget:spot/public/coins (unavailable)",
        updatedAt: Date.now(),
        needsLogin: false,
        error: String(body?.msg ?? body?.message ?? "unexpected response")
      };
    }
    const symbol = coin.toUpperCase();
    const rows = listOf(body?.data);
    const entry = rows.find((row) => String(row?.coin ?? row?.currency ?? "").toUpperCase() === symbol) ?? rows[0];
    const chains = [];
    for (const raw of listOf(entry?.chains ?? entry?.networkList)) {
      const name = String(raw?.chain ?? raw?.chainName ?? raw?.network ?? "").trim().toUpperCase();
      if (!name)
        continue;
      chains.push({
        name,
        deposit: asBool(raw?.rechargeable ?? raw?.depositEnable, true),
        withdraw: asBool(raw?.withdrawable ?? raw?.withdrawEnable, true),
        depositDelayed: false,
        withdrawDelayed: false,
        fee: num4(raw?.withdrawFee ?? raw?.withdraw_fee),
        feePercent: null,
        minWithdraw: num4(raw?.minWithdrawAmount ?? raw?.minWithdraw ?? raw?.withdrawMin),
        maxWithdraw: num4(raw?.maxWithdrawAmount ?? raw?.maxWithdraw ?? raw?.withdrawMax)
      });
    }
    return {
      coin,
      deposit: coinsDeposit(chains, asBool(entry?.depositAllEnable, true)),
      withdraw: coinsWithdraw(chains, asBool(entry?.withdrawAllEnable, true)),
      chains,
      priceUsdt: null,
      source: "bitget:spot/public/coins",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  function lbankInfoFrom(depositBody, withdrawBody, coin) {
    const symbol = coin.toLowerCase();
    const depositData = depositBody?.data ?? null;
    const withdrawRows = String(withdrawBody?.result) === "true" && Array.isArray(withdrawBody?.data) ? withdrawBody.data.filter((row) => String(row?.assetCode ?? "").toLowerCase() === symbol) : [];
    const chains = [];
    const byName = new Map;
    for (const raw of listOf(depositData?.chainList)) {
      const name = chainNameOf(raw);
      if (!name || byName.has(name))
        continue;
      const reason = String(raw?.depositCloseReason ?? "").trim();
      const chain = {
        name,
        deposit: asBool(raw?.depositEnabled, true) && !reason,
        withdraw: true,
        depositDelayed: false,
        withdrawDelayed: false,
        fee: null,
        feePercent: null,
        minWithdraw: null,
        maxWithdraw: null
      };
      byName.set(name, chain);
      chains.push(chain);
    }
    for (const raw of listOf(withdrawRows)) {
      const name = chainNameOf({ chain: raw?.chain, network: raw?.chain });
      if (!name)
        continue;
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
          maxWithdraw: null
        };
        byName.set(name, chain);
        chains.push(chain);
      }
      chain.withdraw = asBool(raw?.canWithDraw, true);
      chain.fee = num4(raw?.fee);
      chain.minWithdraw = num4(raw?.min);
    }
    const deposit = chains.length ? coinsDeposit(chains) : asBool(depositData?.depositEnabled, true);
    const withdraw = chains.length ? coinsWithdraw(chains) : true;
    return {
      coin,
      deposit,
      withdraw,
      chains,
      priceUsdt: null,
      source: withdrawRows.length ? "lbank:withdrawConfigs + deposit/chains" : "lbank:deposit/chains",
      updatedAt: Date.now(),
      needsLogin: false
    };
  }
  var gateChainsUrl = (coin) => `https://api.gateio.ws/api/v4/wallet/currency_chains?currency=${encodeURIComponent(coin)}`;
  var gateFeeUrl = (coin) => `/api/web/v1/withdraw/depositwithdraw/getCoinsDepositWithdrawFee?keyword=${encodeURIComponent(coin)}&page_size=50`;
  var gateTickerUrl = (coin) => `https://api.gateio.ws/api/v4/spot/tickers?currency_pair=${encodeURIComponent(coin)}_USDT`;
  var mexcCurrencyUrl = (coin) => `/api/platform/asset/api/asset/spot/currency/v3?currency=${encodeURIComponent(coin)}`;
  var mexcTickerUrl = (coin) => `https://api.mexc.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;
  var binanceAllCoinsUrl = "https://www.binance.com/bapi/capital/v1/public/capital/getNetworkCoinAll";
  var binanceTickerUrl = (coin) => `https://api.binance.com/api/v3/ticker/price?symbol=${encodeURIComponent(coin)}USDT`;
  var kucoinCurrencyUrl = (coin) => `https://api.kucoin.com/api/v3/currencies/${encodeURIComponent(coin)}`;
  var kucoinTickerUrl = (coin) => `https://api.kucoin.com/api/v1/market/orderbook/level1?symbol=${encodeURIComponent(coin)}-USDT`;
  var bybitCoinUrl = (coin) => `https://api2.bybit.com/v3/private/cht/asset-common/coin-config?coin=${encodeURIComponent(coin)}`;
  var bybitTickerUrl = (coin) => `https://api.bybit.com/v5/market/tickers?category=spot&symbol=${encodeURIComponent(coin)}USDT`;
  var okxCurrencyUrl = (coin) => `https://www.okx.com/api/v5/asset/currencies?ccy=${encodeURIComponent(coin)}`;
  var okxTickerUrl = (coin) => `https://www.okx.com/api/v5/market/ticker?instId=${encodeURIComponent(coin)}-USDT`;
  var bitgetCoinUrl = (coin) => `https://api.bitget.com/api/v2/spot/public/coins?coin=${encodeURIComponent(coin)}`;
  var bitgetTickerUrl = (coin) => `https://api.bitget.com/api/v2/spot/market/tickers?symbol=${encodeURIComponent(coin)}USDT`;
  var lbankWithdrawUrl = (coin) => `https://api.lbkex.com/v2/withdrawConfigs.do?assetCode=${encodeURIComponent(coin.toLowerCase())}`;
  var lbankDepositUrl = (coin) => `https://www.lbank.com/lbk-api/coin-wallet-center/wallet/deposit/chains?assetCode=${encodeURIComponent(coin.toUpperCase())}`;
  var lbankTickerUrl = (coin) => `https://api.lbkex.com/v2/ticker.do?symbol=${encodeURIComponent(`${coin.toLowerCase()}_usdt`)}`;
  async function gateFeeBody(coin) {
    if (typeof fetch !== "function")
      throw new Error("fetch unavailable");
    const response = await fetch(gateFeeUrl(coin), {
      credentials: "same-origin",
      headers: { accept: "application/json" }
    });
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  async function bybitCoinBody(coin) {
    if (typeof fetch === "function" && /(^|\.)bybit\.com$/.test(location.hostname)) {
      try {
        const response = await fetch(bybitCoinUrl(coin), {
          credentials: "include",
          headers: { accept: "application/json" }
        });
        if (response.ok)
          return response.json();
      } catch {}
    }
    return requestJson(bybitCoinUrl(coin));
  }
  async function mexcCurrencyBody(coin) {
    if (typeof fetch !== "function")
      throw new Error("fetch unavailable");
    const response = await fetch(mexcCurrencyUrl(coin), {
      credentials: "same-origin",
      headers: { accept: "application/json" }
    });
    if (!response.ok)
      throw new Error(`HTTP ${response.status}`);
    return response.json();
  }
  async function gatePriceUsdt(coin) {
    try {
      const rows = await requestJson(gateTickerUrl(coin), 8000);
      const pair = `${coin.toUpperCase()}_USDT`;
      const row = Array.isArray(rows) ? rows.find((item) => String(item?.currency_pair).toUpperCase() === pair) : null;
      return num4(row?.last);
    } catch {
      return null;
    }
  }
  async function mexcPriceUsdt(coin) {
    try {
      const raw = await requestJson(mexcTickerUrl(coin), 8000);
      return num4(raw?.price);
    } catch {
      return null;
    }
  }
  async function binancePriceUsdt(coin) {
    try {
      const raw = await requestJson(binanceTickerUrl(coin), 8000);
      return num4(raw?.price);
    } catch {
      return null;
    }
  }
  async function kucoinPriceUsdt(coin) {
    try {
      const raw = await requestJson(kucoinTickerUrl(coin), 8000);
      return num4(raw?.data?.price);
    } catch {
      return null;
    }
  }
  async function bybitPriceUsdt(coin) {
    try {
      const raw = await requestJson(bybitTickerUrl(coin), 8000);
      return num4(raw?.result?.list?.[0]?.lastPrice);
    } catch {
      return null;
    }
  }
  async function okxPriceUsdt(coin) {
    try {
      const raw = await requestJson(okxTickerUrl(coin), 8000);
      return num4(raw?.data?.[0]?.last);
    } catch {
      return null;
    }
  }
  async function bitgetPriceUsdt(coin) {
    try {
      const raw = await requestJson(bitgetTickerUrl(coin), 8000);
      return num4(raw?.data?.[0]?.lastPr);
    } catch {
      return null;
    }
  }
  async function lbankPriceUsdt(coin) {
    if (coin.toUpperCase() === "USDT")
      return 1;
    try {
      const raw = await requestJson(lbankTickerUrl(coin), 8000);
      return num4(raw?.data?.[0]?.ticker?.latest);
    } catch {
      return null;
    }
  }
  function readCache(site, coin) {
    const cached = getStored(cacheKey(site, coin), null);
    if (!cached || !cached.updatedAt)
      return null;
    if (Date.now() - cached.updatedAt > CACHE_TTL)
      return null;
    return cached;
  }
  function unavailable(coin, message) {
    return {
      coin,
      deposit: true,
      withdraw: true,
      chains: [],
      priceUsdt: null,
      source: "unavailable",
      updatedAt: Date.now(),
      needsLogin: false,
      error: message
    };
  }
  var binanceCoinsCache = null;
  async function binanceCoinsPayload() {
    if (binanceCoinsCache && Date.now() - binanceCoinsCache.at < CACHE_TTL)
      return binanceCoinsCache.body;
    const body = await requestJson(binanceAllCoinsUrl, 20000);
    binanceCoinsCache = { at: Date.now(), body };
    return body;
  }
  async function getCoinInfo(site, coin, force = false) {
    if (!force) {
      const cached = readCache(site, coin);
      if (cached)
        return cached;
    }
    if (site === "gate") {
      let feeBody = null;
      let chainsRaw = [];
      let answered = false;
      try {
        feeBody = await gateFeeBody(coin);
        answered = true;
      } catch (error) {
        log("gate deposit/withdraw fee table failed", error);
      }
      const info = gateInfoFrom(feeBody, coin);
      if (!info.chains.length) {
        try {
          chainsRaw = await requestJson(gateChainsUrl(coin));
          answered = true;
          Object.assign(info, gateInfoFrom(feeBody, coin, chainsRaw));
        } catch (error) {
          log("gate currency_chains failed", error);
        }
      }
      if (!info.chains.length) {
        if (!answered)
          return unavailable(coin, "Gate API unreachable");
        info.error = "Coin is not listed on Gate";
      }
      if (info.priceUsdt == null)
        info.priceUsdt = await gatePriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "mexc") {
      let body;
      try {
        body = await mexcCurrencyBody(coin);
      } catch (error) {
        log("mexc currency/v3 failed", error);
        return unavailable(coin, "MEXC asset API unreachable");
      }
      const info = mexcInfoFrom(body, coin);
      if (info.priceUsdt == null && !info.needsLogin)
        info.priceUsdt = await mexcPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "binance") {
      let body;
      try {
        body = await binanceCoinsPayload();
      } catch (error) {
        log("binance getNetworkCoinAll failed", error);
        return unavailable(coin, "Binance asset API unreachable");
      }
      const info = binanceInfoFrom(body, coin);
      if (info.priceUsdt == null)
        info.priceUsdt = await binancePriceUsdt(coin);
      if (!info.chains.length && !info.error)
        info.error = "Coin is not listed on Binance";
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "kucoin") {
      let body;
      try {
        body = await requestJson(kucoinCurrencyUrl(coin));
      } catch (error) {
        log("kucoin currencies failed", error);
        return unavailable(coin, "KuCoin asset API unreachable");
      }
      const info = kucoinInfoFrom(body, coin);
      if (info.priceUsdt == null && !info.error)
        info.priceUsdt = await kucoinPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "bybit") {
      let body;
      try {
        body = await bybitCoinBody(coin);
      } catch (error) {
        log("bybit coin-config failed", error);
        return unavailable(coin, "Bybit asset API unreachable");
      }
      const info = bybitInfoFrom(body, coin);
      if (info.priceUsdt == null && !info.needsLogin)
        info.priceUsdt = await bybitPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "okx") {
      let body;
      try {
        body = await requestJson(okxCurrencyUrl(coin));
      } catch (error) {
        log("okx asset/currencies requires a session", error);
        const info = {
          coin,
          deposit: true,
          withdraw: true,
          chains: [],
          priceUsdt: await okxPriceUsdt(coin),
          source: "okx:asset/currencies (login required)",
          updatedAt: Date.now(),
          needsLogin: true
        };
        setStored(cacheKey(site, coin), info);
        return info;
      }
      const info = okxInfoFrom(body, coin);
      if (!info.chains.length && !info.error && !info.needsLogin)
        info.error = "Coin is not listed on OKX";
      if (info.priceUsdt == null && !info.needsLogin)
        info.priceUsdt = await okxPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "bitget") {
      let body;
      try {
        body = await requestJson(bitgetCoinUrl(coin));
      } catch (error) {
        log("bitget spot/public/coins failed", error);
        return unavailable(coin, "Bitget asset API unreachable");
      }
      const info = bitgetInfoFrom(body, coin);
      if (!info.chains.length && !info.error)
        info.error = "Coin is not listed on Bitget";
      if (info.priceUsdt == null)
        info.priceUsdt = await bitgetPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    if (site === "lbank") {
      let depositBody = null;
      let withdrawBody = null;
      let answered = false;
      try {
        withdrawBody = await requestJson(lbankWithdrawUrl(coin));
        answered = true;
      } catch (error) {
        log("lbank withdrawConfigs failed", error);
      }
      try {
        depositBody = await requestJson(lbankDepositUrl(coin));
        answered = true;
      } catch (error) {
        log("lbank deposit/chains failed", error);
      }
      if (!answered)
        return unavailable(coin, "LBank asset API unreachable");
      const info = lbankInfoFrom(depositBody, withdrawBody, coin);
      if (!info.chains.length && !info.error)
        info.error = "Coin is not listed on LBank";
      if (info.priceUsdt == null)
        info.priceUsdt = await lbankPriceUsdt(coin);
      setStored(cacheKey(site, coin), info);
      return info;
    }
    return unavailable(coin, "Unsupported site");
  }

  // src/lib/panel.ts
  var POS_KEY3 = "ui.panel.pos";
  var COLLAPSE_KEY3 = "ui.panel.collapsed";
  var CSS5 = `
:host { all: initial; }
.panel {
  position: fixed;
  z-index: 2147483000;
  min-width: 216px;
  max-width: 268px;
  font: 12px/1.45 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: #e6edf3;
  background: rgba(13, 17, 23, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.12);
  border-radius: 10px;
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
  backdrop-filter: blur(6px);
  overflow: hidden;
  user-select: none;
}
.panel.pos-bottom-left { left: 14px; bottom: 14px; }
.panel.pos-bottom-right { right: 14px; bottom: 14px; }
.panel.pos-top-left { left: 14px; top: 70px; }
.panel.pos-top-right { right: 14px; top: 70px; }
.head {
  display: flex; align-items: center; gap: 4px;
  padding: 6px 8px; cursor: move;
  background: rgba(255, 255, 255, 0.04);
}
.coin { font-weight: 700; letter-spacing: 0.02em; }
.quote { color: #8b949e; font-size: 11px; }
.grow { flex: 1; }
.icon {
  all: unset; cursor: pointer; padding: 0 4px; border-radius: 4px;
  color: #8b949e; font-size: 13px; line-height: 1;
}
.icon:hover { color: #e6edf3; background: rgba(255, 255, 255, 0.08); }
.body { padding: 8px; display: flex; flex-direction: column; gap: 7px; }
.panel[data-collapsed="true"] .body { display: none; }
.chips { display: flex; gap: 6px; }
.chip {
  flex: 1; display: inline-flex; align-items: center; gap: 4px;
  padding: 3px 6px; border-radius: 6px; font-size: 11px;
  background: rgba(255, 255, 255, 0.05); color: #8b949e;
}
.chip i { width: 6px; height: 6px; border-radius: 50%; background: #6e7681; flex: none; }
.chip b { margin-left: auto; font-weight: 600; color: #8b949e; }
.chip.ok { color: #c9d1d9; } .chip.ok i { background: #2ea043; } .chip.ok b { color: #3fb950; }
.chip.bad { color: #c9d1d9; } .chip.bad i { background: #f85149; } .chip.bad b { color: #f85149; }
.chip.warn i { background: #d29922; } .chip.warn b { color: #d29922; }
.chains { display: flex; flex-direction: column; gap: 2px; max-height: 168px; overflow-y: auto; }
.chain {
  display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 0 6px;
  font-size: 11px; padding: 3px 4px; border-radius: 4px; background: rgba(255, 255, 255, 0.03);
}
.chain .name { color: #c9d1d9; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.chain .flags { display: flex; gap: 6px; font-variant-numeric: tabular-nums; }
.chain .flags span { color: #6e7681; }
.chain .flags span.yes { color: #3fb950; }
.chain .flags span.no { color: #f85149; }
.chain .fee {
  grid-column: 1 / -1; font-size: 10px; color: #ead05a;
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.chain.hint { display: block; color: #d29922; font-size: 10px; background: none; padding: 2px 4px; }
.actions { display: flex; gap: 6px; }
.btn {
  all: unset; flex: 1; text-align: center; cursor: pointer;
  padding: 5px 8px; border-radius: 6px; font-size: 11px; font-weight: 600;
  color: #e6edf3; background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.08);
}
.btn:hover { background: rgba(255, 255, 255, 0.14); }
.btn.primary { background: #1f6feb; border-color: #1f6feb; }
.btn.primary:hover { background: #2f81f7; }
.foot { font-size: 10px; color: #6e7681; display: flex; gap: 6px; align-items: center; }
.foot .rate { margin-left: auto; font-size: 12px; font-weight: 600; color: #ead05a; white-space: nowrap; }
.foot .retry { all: unset; cursor: pointer; color: #58a6ff; }
`;
  function formatCoin(value) {
    return value.toLocaleString("id-ID", { maximumFractionDigits: 8 });
  }
  function feeLabel(chain, coin, priceUsdt, usdtIdr) {
    const parts = [];
    if (chain.fee != null) {
      const coinAmount = `${formatCoin(chain.fee)} ${coin}`;
      if (priceUsdt && usdtIdr) {
        parts.push(`${coinAmount} ≈ ${formatIdr(chain.fee * priceUsdt * usdtIdr, { prefix: "Rp. " })}`);
      } else {
        parts.push(coinAmount);
      }
    }
    if (chain.feePercent)
      parts.push(`${formatCoin(chain.feePercent)}%`);
    return `fee ${parts.join(" + ")}`;
  }
  function timeAgo(timestamp) {
    if (!timestamp)
      return "never";
    const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
    if (seconds < 60)
      return `${seconds}s ago`;
    if (seconds < 3600)
      return `${Math.round(seconds / 60)}m ago`;
    if (seconds < 86400)
      return `${Math.round(seconds / 3600)}h ago`;
    return `${Math.round(seconds / 86400)}d ago`;
  }
  function mountPanel(options) {
    const host = document.createElement("div");
    host.id = "tradecat-panel-host";
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = CSS5;
    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
    <div class="head">
      <span class="coin">—</span>
      <span class="quote"></span>
      <span class="grow"></span>
      <button class="icon" data-act="refresh" title="Refresh coin info">↻</button>
      <button class="icon" data-act="collapse" title="Collapse">−</button>
    </div>
    <div class="body">
      <div class="chips">
        <span class="chip" data-kind="dep"><i></i>Deposit<b>—</b></span>
        <span class="chip" data-kind="wd"><i></i>Withdraw<b>—</b></span>
      </div>
      <div class="chains"></div>
      <div class="actions">
        <button class="btn primary" data-act="deposit">Deposit</button>
        <button class="btn" data-act="withdraw">Withdraw</button>
      </div>
      <div class="foot"></div>
    </div>`;
    shadow.append(style, panel);
    const $ = (selector) => panel.querySelector(selector);
    const coinEl = $(".coin");
    const quoteEl = $(".quote");
    const depChip = $('.chip[data-kind="dep"]');
    const wdChip = $('.chip[data-kind="wd"]');
    const chainsEl = $(".chains");
    const footEl = $(".foot");
    let coin = "";
    let quote = "";
    let info = null;
    let loading = false;
    const applyPosition = () => {
      const saved = getStored(POS_KEY3, null);
      panel.classList.remove("pos-bottom-left", "pos-bottom-right", "pos-top-left", "pos-top-right");
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        panel.style.left = `${saved.left}px`;
        panel.style.top = `${saved.top}px`;
        panel.style.right = "auto";
        panel.style.bottom = "auto";
        return;
      }
      panel.style.left = "";
      panel.style.top = "";
      panel.style.right = "";
      panel.style.bottom = "";
      const position = options.getConfig().position || "bottom-left";
      panel.classList.add(`pos-${position}`);
    };
    const setChip = (chip, available, delayed = false) => {
      const value = chip.querySelector("b");
      chip.classList.remove("ok", "bad", "warn");
      if (available === null) {
        value.textContent = "—";
        return;
      }
      if (available) {
        chip.classList.add(delayed ? "warn" : "ok");
        value.textContent = delayed ? "delayed" : "enabled";
      } else {
        chip.classList.add("bad");
        value.textContent = "disabled";
      }
    };
    const render = () => {
      coinEl.textContent = coin || "—";
      quoteEl.textContent = quote ? `/${quote}` : "";
      if (loading) {
        setChip(depChip, null);
        setChip(wdChip, null);
        footEl.textContent = "loading coin info…";
        return;
      }
      if (!info || info.error) {
        setChip(depChip, null);
        setChip(wdChip, null);
        chainsEl.textContent = "";
        footEl.innerHTML = "";
        const message = document.createElement("span");
        message.textContent = info?.error ? `${info.error} · ` : "no coin info · ";
        const retry = document.createElement("button");
        retry.className = "retry";
        retry.textContent = "retry";
        retry.addEventListener("click", () => void load(true));
        footEl.append(message, retry);
        return;
      }
      const depositDelayed = info.chains.some((chain) => chain.depositDelayed);
      const withdrawDelayed = info.chains.some((chain) => chain.withdrawDelayed);
      const unknown = info.needsLogin && info.chains.length === 0;
      setChip(depChip, unknown ? null : info.deposit, depositDelayed);
      setChip(wdChip, unknown ? null : info.withdraw, withdrawDelayed);
      chainsEl.textContent = "";
      if (options.getConfig().showChains && info.chains.length) {
        for (const chain of info.chains) {
          const row = document.createElement("div");
          row.className = "chain";
          const name = document.createElement("span");
          name.className = "name";
          name.textContent = chain.name;
          name.title = chain.name;
          const flags = document.createElement("span");
          flags.className = "flags";
          const dep = document.createElement("span");
          dep.textContent = chain.deposit ? "D✓" : "D✗";
          dep.className = chain.deposit ? "yes" : "no";
          dep.title = chain.deposit ? "deposit enabled" : "deposit disabled";
          const wd = document.createElement("span");
          wd.textContent = chain.withdraw ? "W✓" : "W✗";
          wd.className = chain.withdraw ? "yes" : "no";
          wd.title = chain.withdraw ? "withdraw enabled" : "withdraw disabled";
          flags.append(dep, wd);
          const details = [
            chain.deposit ? "deposit enabled" : "deposit disabled",
            chain.withdraw ? "withdraw enabled" : "withdraw disabled"
          ];
          if (chain.fee != null)
            details.push(`fee ${formatCoin(chain.fee)} ${coin}`);
          if (chain.feePercent)
            details.push(`+ ${formatCoin(chain.feePercent)}%`);
          if (chain.minWithdraw != null)
            details.push(`min ${formatCoin(chain.minWithdraw)} ${coin}`);
          if (chain.maxWithdraw != null)
            details.push(`max ${formatCoin(chain.maxWithdraw)} ${coin}`);
          row.title = `${chain.name} · ${details.join(" · ")}`;
          row.append(name, flags);
          if (!info.needsLogin && (chain.fee != null || chain.feePercent != null)) {
            const fee = document.createElement("span");
            fee.className = "fee";
            fee.textContent = feeLabel(chain, coin, info.priceUsdt, currentRate().rate);
            row.append(fee);
          }
          chainsEl.append(row);
        }
      }
      if (info.needsLogin) {
        const hint = document.createElement("div");
        hint.className = "chain hint";
        hint.textContent = "Log in to load network fees";
        hint.title = "Networks and fees come from the exchange session; the orderbook keeps working without it.";
        chainsEl.append(hint);
      }
      const rate = currentRate();
      footEl.textContent = "";
      const ago = document.createElement("span");
      ago.textContent = timeAgo(info.updatedAt);
      footEl.append(ago);
      if (rate.rate) {
        const rateEl = document.createElement("span");
        rateEl.className = "rate";
        rateEl.textContent = `1 USDT = ${formatIdr(rate.rate, { mode: "full", prefix: "Rp. " })}`;
        footEl.append(rateEl);
      }
      footEl.title = `${info.source}${rate.source ? ` · rate from ${rate.source} (${timeAgo(rate.updatedAt)})` : ""}`;
    };
    const load = async (force = false) => {
      if (!coin)
        return;
      loading = true;
      render();
      try {
        info = await getCoinInfo(options.site, coin, force);
      } finally {
        loading = false;
        render();
      }
    };
    const syncPair = () => {
      const pair = currentPair();
      if (!pair) {
        host.style.display = "none";
        return;
      }
      host.style.display = "";
      const nextCoin = pair.base;
      const nextQuote = pair.quote;
      if (nextCoin !== coin || nextQuote !== quote) {
        coin = nextCoin;
        quote = nextQuote;
        info = null;
        load();
        return;
      }
      render();
    };
    panel.addEventListener("click", (event) => {
      const target = event.target.closest("[data-act]");
      if (!target)
        return;
      const action = target.dataset["act"];
      if (action === "deposit")
        window.open(depositUrl(options.site, coin), "_blank", "noopener");
      if (action === "withdraw")
        window.open(withdrawUrl(options.site, coin), "_blank", "noopener");
      if (action === "refresh")
        load(true);
      if (action === "collapse") {
        const collapsed = panel.dataset["collapsed"] !== "true";
        panel.dataset["collapsed"] = String(collapsed);
        target.textContent = collapsed ? "+" : "−";
        setStored(COLLAPSE_KEY3, collapsed);
      }
    });
    const head = $(".head");
    let drag = null;
    head.addEventListener("pointerdown", (event) => {
      if (event.target.closest("[data-act]"))
        return;
      const rect = panel.getBoundingClientRect();
      drag = { startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
      head.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    head.addEventListener("pointermove", (event) => {
      if (!drag)
        return;
      const left = Math.max(0, Math.min(window.innerWidth - 80, drag.left + event.clientX - drag.startX));
      const top = Math.max(0, Math.min(window.innerHeight - 40, drag.top + event.clientY - drag.startY));
      panel.style.left = `${left}px`;
      panel.style.top = `${top}px`;
      panel.style.right = "auto";
      panel.style.bottom = "auto";
    });
    head.addEventListener("pointerup", (event) => {
      if (!drag)
        return;
      const rect = panel.getBoundingClientRect();
      setStored(POS_KEY3, { left: Math.round(rect.left), top: Math.round(rect.top) });
      drag = null;
      try {
        head.releasePointerCapture(event.pointerId);
      } catch {}
    });
    const mount = () => {
      if (!document.body) {
        requestAnimationFrame(mount);
        return;
      }
      document.body.appendChild(host);
      applyPosition();
      if (getStored(COLLAPSE_KEY3, false)) {
        panel.dataset["collapsed"] = "true";
        $('[data-act="collapse"]').textContent = "+";
      }
      syncPair();
    };
    mount();
    return {
      refresh: () => {
        applyPosition();
        syncPair();
      },
      destroy: () => host.remove()
    };
  }

  // src/main.ts
  function num5(key, fallback) {
    const raw = getStored(key, fallback);
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }
  function str(key, fallback) {
    const raw = getStored(key, fallback);
    if (typeof raw === "string")
      return raw;
    if (raw == null)
      return fallback;
    return String(raw);
  }
  function bool(key, fallback) {
    const raw = getStored(key, fallback);
    if (typeof raw === "boolean")
      return raw;
    if (typeof raw === "string")
      return /^(true|1|on|yes)$/i.test(raw);
    if (typeof raw === "number")
      return raw !== 0;
    return fallback;
  }
  var asMode = (value, fallback) => value === "full" || value === "compact" || value === "auto" ? value : fallback;
  var cachedOrderbookConfig = null;
  var cachedOrderbookConfigAt = 0;
  function orderbookConfig() {
    const now = Date.now();
    if (cachedOrderbookConfig && now - cachedOrderbookConfigAt < 3000)
      return cachedOrderbookConfig;
    cachedOrderbookConfig = {
      showPrice: bool("idr.showPrice", true),
      convertTotal: bool("idr.convertTotal", true),
      priceMode: asMode(str("idr.priceFormat", "full"), "full"),
      volumeMode: asMode(str("idr.volumeFormat", "full"), "full"),
      prefix: str("idr.prefix", ""),
      priceColor: str("idr.priceColor", "#ead05a"),
      volumeColor: str("idr.volumeColor", "#ead05a"),
      fit: bool("idr.fit", true)
    };
    cachedOrderbookConfigAt = now;
    return cachedOrderbookConfig;
  }
  function panelConfig() {
    return {
      enabled: bool("coin.panel", true),
      showChains: bool("coin.showChains", true),
      position: str("coin.position", "bottom-left")
    };
  }
  function watchNavigation(onChange) {
    let last = location.href;
    const check = () => {
      if (location.href === last)
        return;
      last = location.href;
      onChange();
    };
    for (const method of ["pushState", "replaceState"]) {
      const original = history[method];
      history[method] = function patched(...args) {
        const result = original.apply(this, args);
        setTimeout(check, 0);
        return result;
      };
    }
    window.addEventListener("popstate", check);
    setInterval(check, 1000);
  }
  function registerMenu(handlers) {
    if (typeof GM_registerMenuCommand !== "function")
      return;
    const register = (label, fn) => {
      try {
        GM_registerMenuCommand(label, fn);
      } catch {}
    };
    register("TradeCat: rescan orderbook", handlers.rescan);
    register("TradeCat: set USDT → IDR rate", handlers.setRate);
    register("TradeCat: debug orderbook", handlers.debug);
    register("TradeCat: open settings", () => {
      if (typeof CAT_userConfig === "function") {
        CAT_userConfig();
        return;
      }
      log("Open the ScriptCat dashboard → this script → Settings.");
    });
  }
  async function boot() {
    const site = detectSite();
    initRate();
    const simple = isSimpleSite(site) ? mountSimpleHud({ getConfig: () => ({ position: panelConfig().position }) }) : null;
    const apiBook = usesApiBook(site) ? site === "okx" ? mountOkxBook() : site === "lbank" ? mountLbankBook({ getConfig: orderbookConfig }) : mountBybitBook() : null;
    const orderbook = simple || apiBook ? null : startOrderbook({ site, getRate: rateValue, getConfig: orderbookConfig });
    const describe = () => orderbook ? describeOrderbook(site) : simple ? simple.describe() : apiBook.describe();
    const rescan = () => {
      orderbook?.rescan();
      apiBook?.refresh();
      simple?.refresh();
    };
    globalThis.TradeCat = {
      describe,
      rescan,
      rate: () => rateValue(),
      setRate: (value) => saveRate(value, "manual")
    };
    const panel = panelConfig().enabled && !simple ? mountPanel({ site, getConfig: panelConfig }) : null;
    onRateChange(rescan);
    getUsdtIdrRate({
      ttlHours: num5("idr.ttlHours", 6),
      enableNetwork: bool("idr.enableNetworkRate", false),
      fallbackRate: num5("idr.fallbackRate", 18000)
    }).then((snapshot) => {
      log(`site=${site} rate=${snapshot.rate} (${snapshot.source})`);
    });
    window.addEventListener("storage", (event) => {
      if (event.key && event.key.startsWith("tradecat:idr"))
        syncRateFromStorage();
    });
    setInterval(syncRateFromStorage, 30000);
    watchNavigation(() => {
      panel?.refresh();
      rescan();
    });
    registerMenu({
      rescan,
      setRate: () => {
        const answer = window.prompt("1 USDT = ? IDR", String(rateValue()));
        if (!answer)
          return;
        const parsed = Number(answer.replace(/[^\d.]/g, ""));
        if (!Number.isFinite(parsed) || parsed <= 0)
          return;
        saveRate(parsed, "manual");
        rescan();
      },
      debug: () => {
        const info = describe();
        log("orderbook debug", info);
        if (typeof GM_notification === "function") {
          GM_notification({ title: "TradeCat", text: `${info.rows} rows · adapter: ${info.adapter}` });
        }
      }
    });
  }
  var earlySite = detectSite();
  if (earlySite === "bybit")
    installBybitDepthHook();
  if (earlySite === "lbank")
    installLbankDepthHook();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => void boot(), { once: true });
  } else {
    boot();
  }
})();

