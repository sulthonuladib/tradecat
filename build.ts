/**
 * Build: bundle the full script, one scoped script per exchange, and the rate
 * updater, then prepend generated userscript metadata.
 *
 *   bun run build          one-shot
 *   bun run build --watch  rebuild on change
 *
 * All filenames are release asset names; `@updateURL` / `@downloadURL` point at
 * `releases/latest/download/<asset>` so the URL stays stable across versions.
 */
import { mkdirSync, readFileSync, watch, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXCHANGE_SITES,
  FULL_OUTPUT,
  RATE_UPDATER_OUTPUT,
  fullConnects,
  fullMatches,
  siteConnects,
  type SiteDefinition,
} from './src/lib/exchanges/manifest';

const root = import.meta.dir;
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const baseMeta = readFileSync(join(root, 'src/meta/base.meta.txt'), 'utf8').trimEnd();
const userConfig = readFileSync(join(root, 'src/meta/userconfig.txt'), 'utf8').trimEnd();
const rateUpdaterMeta = readFileSync(join(root, 'src/meta/rate-updater.meta.txt'), 'utf8').trimEnd();

const RELEASE_BASE = 'https://github.com/sulthonuladib/tradecat/releases/latest/download';
const FULL_DESCRIPTION =
  'IDR price beside every orderbook price, Total (USDT) replaced by IDR volume, plus deposit/withdraw status with chain details and quick Deposit/Withdraw buttons. Works on gate.com, mexc.fm, binance.com, kucoin.com, bybit.com, okx.com, bitget.com, lbank.com and htx.com; Indodax gets a compact fee + 1% margin readout and mobee.com, tokocrypto.com and reku.id the deposit/withdraw panel. Install the TradeCat rate updater first.';

interface Target {
  entry: string;
  out: string;
  site: SiteDefinition | null;
}

const targets: Target[] = [
  { entry: 'src/entries/full.ts', out: FULL_OUTPUT, site: null },
  ...EXCHANGE_SITES.map((site) => ({
    entry: `src/entries/${site.id}.ts`,
    out: site.output,
    site,
  })),
  { entry: 'src/rate-updater.ts', out: RATE_UPDATER_OUTPUT, site: null },
];

function metaBlock(site: SiteDefinition | null): string {
  const name = site ? `TradeCat · IDR Orderbook · ${site.label}` : 'TradeCat · IDR Orderbook';
  const description = site ? site.description : FULL_DESCRIPTION;
  const matches = site ? site.matches : fullMatches();
  const connects = site ? siteConnects(site) : fullConnects();
  const output = site ? site.output : FULL_OUTPUT;

  return [
    '// ==UserScript==',
    `// @name         ${name}`,
    baseMeta,
    `// @updateURL    ${RELEASE_BASE}/${output}`,
    `// @downloadURL  ${RELEASE_BASE}/${output}`,
    `// @version      ${pkg.version}`,
    `// @description  ${description}`,
    ...matches.map((match) => `// @match        ${match}`),
    ...connects.map((host) => `// @connect      ${host}`),
    '// ==/UserScript==',
    '',
    userConfig,
  ].join('\n');
}

function updaterMetaBlock(): string {
  return rateUpdaterMeta.replace('{{version}}', pkg.version);
}

function metadataFor(target: Target): string {
  if (target.out === RATE_UPDATER_OUTPUT) return updaterMetaBlock();
  return metaBlock(target.site);
}

async function buildAll(): Promise<void> {
  mkdirSync(join(root, 'dist'), { recursive: true });

  for (const target of targets) {
    const result = await Bun.build({
      entrypoints: [join(root, target.entry)],
      target: 'browser',
      format: 'iife',
      minify: false,
      sourcemap: 'none',
      define: {
        __TRADECAT_TARGET_SITE__: JSON.stringify(target.site?.id ?? ''),
      },
    });

    if (!result.success) {
      console.error(`build failed: ${target.entry}`);
      for (const message of result.logs) console.error(message);
      process.exitCode = 1;
      continue;
    }

    const [artifact] = result.outputs;
    if (!artifact) {
      console.error(`build produced no output: ${target.entry}`);
      process.exitCode = 1;
      continue;
    }

    const code = await artifact.text();
    const output = join(root, 'dist', target.out);
    writeFileSync(output, `${metadataFor(target)}\n\n${code}\n`);
    console.log(`built dist/${target.out} (${(code.length / 1024).toFixed(1)} kB)`);
  }
}

await buildAll();

if (process.argv.includes('--watch')) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const rebuild = (): void => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void buildAll();
    }, 120);
  };

  watch(join(root, 'src'), { recursive: true }, rebuild);
  watch(join(root, 'package.json'), rebuild);
  console.log('watching src/ and package.json for changes…');
}
