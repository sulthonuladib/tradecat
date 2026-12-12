/**
 * Floating panel: deposit / withdraw availability (per chain) for the coin of
 * the current pair, plus quick Deposit / Withdraw buttons.
 *
 * Rendered inside a shadow root so the exchange CSS can never leak in (or out).
 */
import { getStored, setStored } from './store';
import { depositUrl, withdrawUrl, currentPair, type SiteId } from './site';
import type { ChainInfo, CoinInfo } from './coininfo/common';
import { currentRate, DOCS_URL, rateIsFallback } from './rate';
import { formatIdr } from './format';
import { setHtml } from './dom';

export interface PanelConfig {
  enabled: boolean;
  showChains: boolean;
  position: string;
}

export interface PanelHandle {
  refresh(): void;
  destroy(): void;
}

const POS_KEY = 'ui.panel.pos';
const COLLAPSE_KEY = 'ui.panel.collapsed';

const CSS = `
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
.foot a.rate { text-decoration: underline; cursor: pointer; }
.foot .retry { all: unset; cursor: pointer; color: #58a6ff; }
`;

function formatCoin(value: number): string {
  return value.toLocaleString('id-ID', { maximumFractionDigits: 8 });
}

/** "fee 0,0005 BTC ≈ Rp 89.000" (+ percent when the exchange charges one). */
function feeLabel(chain: ChainInfo, coin: string, priceUsdt: number | null, usdtIdr: number): string {
  const parts: string[] = [];
  if (chain.fee != null) {
    const coinAmount = `${formatCoin(chain.fee)} ${coin}`;
    if (priceUsdt && usdtIdr) {
      parts.push(`${coinAmount} ≈ ${formatIdr(chain.fee * priceUsdt * usdtIdr, { prefix: 'Rp. ' })}`);
    } else {
      parts.push(coinAmount);
    }
  }
  if (chain.feePercent) parts.push(`${formatCoin(chain.feePercent)}%`);
  return `fee ${parts.join(' + ')}`;
}

function timeAgo(timestamp: number): string {
  if (!timestamp) return 'never';
  const seconds = Math.max(0, Math.round((Date.now() - timestamp) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.round(seconds / 3600)}h ago`;
  return `${Math.round(seconds / 86400)}d ago`;
}

export function mountPanel(options: {
  site: SiteId;
  getConfig: () => PanelConfig;
  getCoinInfo: (site: SiteId, coin: string, force?: boolean) => Promise<CoinInfo>;
}): PanelHandle {
  const host = document.createElement('div');
  host.id = 'tradecat-panel-host';
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = CSS;

  const panel = document.createElement('div');
  panel.className = 'panel';
  setHtml(panel, `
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
    </div>`);

  shadow.append(style, panel);

  const $ = <T extends Element>(selector: string): T => panel.querySelector(selector) as T;
  const coinEl = $<HTMLElement>('.coin');
  const quoteEl = $<HTMLElement>('.quote');
  const depChip = $<HTMLElement>('.chip[data-kind="dep"]');
  const wdChip = $<HTMLElement>('.chip[data-kind="wd"]');
  const chainsEl = $<HTMLElement>('.chains');
  const footEl = $<HTMLElement>('.foot');

  let coin = '';
  let quote = '';
  let info: CoinInfo | null = null;
  let loading = false;

  const applyPosition = (): void => {
    const saved = getStored<{ left: number; top: number } | null>(POS_KEY, null);
    panel.classList.remove('pos-bottom-left', 'pos-bottom-right', 'pos-top-left', 'pos-top-right');
    if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
      panel.style.left = `${saved.left}px`;
      panel.style.top = `${saved.top}px`;
      panel.style.right = 'auto';
      panel.style.bottom = 'auto';
      return;
    }
    panel.style.left = '';
    panel.style.top = '';
    panel.style.right = '';
    panel.style.bottom = '';
    const position = options.getConfig().position || 'bottom-left';
    panel.classList.add(`pos-${position}`);
  };

  const setChip = (chip: HTMLElement, available: boolean | null, delayed = false): void => {
    const value = chip.querySelector('b')!;
    chip.classList.remove('ok', 'bad', 'warn');
    if (available === null) {
      value.textContent = '—';
      return;
    }
    if (available) {
      chip.classList.add(delayed ? 'warn' : 'ok');
      value.textContent = delayed ? 'delayed' : 'enabled';
    } else {
      chip.classList.add('bad');
      value.textContent = 'disabled';
    }
  };

  const render = (): void => {
    coinEl.textContent = coin || '—';
    quoteEl.textContent = quote ? `/${quote}` : '';

    if (loading) {
      setChip(depChip, null);
      setChip(wdChip, null);
      footEl.textContent = 'loading coin info…';
      return;
    }

    if (!info || info.error) {
      setChip(depChip, null);
      setChip(wdChip, null);
      chainsEl.textContent = '';
      footEl.replaceChildren();
      const message = document.createElement('span');
      message.textContent = info?.error ? `${info.error} · ` : 'no coin info · ';
      const retry = document.createElement('button');
      retry.className = 'retry';
      retry.textContent = 'retry';
      retry.addEventListener('click', () => void load(true));
      footEl.append(message, retry);
      return;
    }

    const depositDelayed = info.chains.some((chain) => chain.depositDelayed);
    const withdrawDelayed = info.chains.some((chain) => chain.withdrawDelayed);
    // With no chains and no session we genuinely do not know - show the chips
    // as unknown instead of a confident green.
    const unknown = info.needsLogin && info.chains.length === 0;
    setChip(depChip, unknown ? null : info.deposit, depositDelayed);
    setChip(wdChip, unknown ? null : info.withdraw, withdrawDelayed);

    chainsEl.textContent = '';
    if (options.getConfig().showChains && info.chains.length) {
      for (const chain of info.chains) {
        const row = document.createElement('div');
        row.className = 'chain';

        const name = document.createElement('span');
        name.className = 'name';
        name.textContent = chain.name;
        name.title = chain.name;

        const flags = document.createElement('span');
        flags.className = 'flags';
        const dep = document.createElement('span');
        dep.textContent = chain.deposit ? 'D✓' : 'D✗';
        dep.className = chain.deposit ? 'yes' : 'no';
        dep.title = chain.deposit ? 'deposit enabled' : 'deposit disabled';
        const wd = document.createElement('span');
        wd.textContent = chain.withdraw ? 'W✓' : 'W✗';
        wd.className = chain.withdraw ? 'yes' : 'no';
        wd.title = chain.withdraw ? 'withdraw enabled' : 'withdraw disabled';
        flags.append(dep, wd);

        const details = [
          chain.deposit ? 'deposit enabled' : 'deposit disabled',
          chain.withdraw ? 'withdraw enabled' : 'withdraw disabled',
        ];
        if (chain.fee != null) details.push(`fee ${formatCoin(chain.fee)} ${coin}`);
        if (chain.feePercent) details.push(`+ ${formatCoin(chain.feePercent)}%`);
        if (chain.minWithdraw != null) details.push(`min ${formatCoin(chain.minWithdraw)} ${coin}`);
        if (chain.maxWithdraw != null) details.push(`max ${formatCoin(chain.maxWithdraw)} ${coin}`);
        row.title = `${chain.name} · ${details.join(' · ')}`;

        row.append(name, flags);

        if (!info.needsLogin && (chain.fee != null || chain.feePercent != null)) {
          const fee = document.createElement('span');
          fee.className = 'fee';
          fee.textContent = feeLabel(chain, coin, info.priceUsdt, currentRate().rate);
          row.append(fee);
        }

        chainsEl.append(row);
      }
    }

    if (info.needsLogin) {
      const hint = document.createElement('div');
      hint.className = 'chain hint';
      hint.textContent = 'Log in to load network fees';
      hint.title = 'Networks and fees come from the exchange session; the orderbook keeps working without it.';
      chainsEl.append(hint);
    }

    const rate = currentRate();
    footEl.textContent = '';

    const ago = document.createElement('span');
    ago.textContent = timeAgo(info.updatedAt);
    footEl.append(ago);

    if (rateIsFallback()) {
      // No updater has written a rate yet: make that visible instead of
      // silently using the constant fallback.
      const hint = document.createElement('a');
      hint.className = 'rate';
      hint.href = DOCS_URL;
      hint.target = '_blank';
      hint.rel = 'noreferrer';
      hint.textContent = 'install rate updater';
      hint.title = `Using the fallback rate (${formatIdr(rate.rate, { mode: 'full', prefix: 'Rp. ' })}). Open the setup guide.`;
      footEl.append(hint);
    } else if (rate.rate) {
      const rateEl = document.createElement('span');
      rateEl.className = 'rate';
      rateEl.textContent = `1 USDT = ${formatIdr(rate.rate, { mode: 'full', prefix: 'Rp. ' })}`;
      footEl.append(rateEl);
    }

    footEl.title = `${info.source}${rate.source ? ` · rate from ${rate.source} (${timeAgo(rate.updatedAt)})` : ''}`;
  };

  const load = async (force = false): Promise<void> => {
    if (!coin) return;
    loading = true;
    render();
    try {
      info = await options.getCoinInfo(options.site, coin, force);
    } finally {
      loading = false;
      render();
    }
  };

  const syncPair = (): void => {
    const pair = currentPair();
    if (!pair) {
      host.style.display = 'none';
      return;
    }
    host.style.display = '';
    const nextCoin = pair.base;
    const nextQuote = pair.quote;
    if (nextCoin !== coin || nextQuote !== quote) {
      coin = nextCoin;
      quote = nextQuote;
      info = null;
      void load();
      return;
    }
    render();
  };

  // --- interactions -------------------------------------------------------
  panel.addEventListener('click', (event) => {
    const target = (event.target as HTMLElement).closest('[data-act]') as HTMLElement | null;
    if (!target) return;
    const action = target.dataset['act'];
    if (action === 'deposit') window.open(depositUrl(options.site, coin), '_blank', 'noopener');
    if (action === 'withdraw') window.open(withdrawUrl(options.site, coin), '_blank', 'noopener');
    if (action === 'refresh') void load(true);
    if (action === 'collapse') {
      const collapsed = panel.dataset['collapsed'] !== 'true';
      panel.dataset['collapsed'] = String(collapsed);
      target.textContent = collapsed ? '+' : '−';
      setStored(COLLAPSE_KEY, collapsed);
    }
  });

  const head = $<HTMLElement>('.head');
  let drag: { startX: number; startY: number; left: number; top: number } | null = null;

  head.addEventListener('pointerdown', (event) => {
    if ((event.target as HTMLElement).closest('[data-act]')) return;
    const rect = panel.getBoundingClientRect();
    drag = { startX: event.clientX, startY: event.clientY, left: rect.left, top: rect.top };
    head.setPointerCapture(event.pointerId);
    event.preventDefault();
  });

  head.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const left = Math.max(0, Math.min(window.innerWidth - 80, drag.left + event.clientX - drag.startX));
    const top = Math.max(0, Math.min(window.innerHeight - 40, drag.top + event.clientY - drag.startY));
    panel.style.left = `${left}px`;
    panel.style.top = `${top}px`;
    panel.style.right = 'auto';
    panel.style.bottom = 'auto';
  });

  head.addEventListener('pointerup', (event) => {
    if (!drag) return;
    const rect = panel.getBoundingClientRect();
    setStored(POS_KEY, { left: Math.round(rect.left), top: Math.round(rect.top) });
    drag = null;
    try {
      head.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }
  });

  // --- mount --------------------------------------------------------------
  const mount = (): void => {
    if (!document.body) {
      requestAnimationFrame(mount);
      return;
    }
    document.body.appendChild(host);
    applyPosition();
    if (getStored<boolean>(COLLAPSE_KEY, false)) {
      panel.dataset['collapsed'] = 'true';
      $<HTMLElement>('[data-act="collapse"]').textContent = '+';
    }
    syncPair();
  };

  mount();

  return {
    refresh: () => {
      applyPosition();
      syncPair();
    },
    destroy: () => host.remove(),
  };
}
