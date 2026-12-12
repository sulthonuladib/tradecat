/**
 * Release/dist verification.
 *
 *   bun run check:dist
 *
 * Asserts every expected script exists, its metadata matches the manifest and
 * package.json, and a per-exchange bundle contains no other exchange's hosts or
 * adapters. The size check is the early warning for a missing code split.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXCHANGE_SITES,
  FULL_OUTPUT,
  RATE_UPDATER_OUTPUT,
  fullConnects,
  fullMatches,
  siteConnects,
} from '../src/lib/exchanges/manifest';

const root = join(import.meta.dir, '..');
const dist = join(root, 'dist');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { version: string };
const RELEASE = 'https://github.com/sulthonuladib/tradecat/releases/latest/download/';

const failures: string[] = [];
const check = (condition: unknown, message: string): void => {
  if (!condition) failures.push(message);
};

interface Meta {
  fields: Map<string, string[]>;
}

function parseMeta(file: string): Meta {
  const text = readFileSync(file, 'utf8');
  const block = text.match(/\/\/ ==UserScript==([\s\S]*?)\/\/ ==\/UserScript==/);
  if (!block) throw new Error(`${file}: no userscript metadata block`);
  const fields = new Map<string, string[]>();
  for (const line of block[1]!.split('\n')) {
    const match = line.match(/^\/\/\s+@(\S+)\s+(.*)$/);
    if (!match) continue;
    const [, key, value] = match;
    const list = fields.get(key!) ?? [];
    list.push(value!.trim());
    fields.set(key!, list);
  }
  return { fields };
}

const meta = (m: Meta, key: string): string[] => m.fields.get(key) ?? [];
const one = (m: Meta, key: string): string => meta(m, key)[0] ?? '';

function sameSet(actual: string[], expected: string[]): boolean {
  return actual.length === expected.length && actual.every((value) => expected.includes(value));
}

const expected = [
  FULL_OUTPUT,
  ...EXCHANGE_SITES.map((site) => site.output),
  RATE_UPDATER_OUTPUT,
].sort();
const actual = readdirSync(dist)
  .filter((file) => file.endsWith('.user.js'))
  .sort();

check(
  JSON.stringify(actual) === JSON.stringify(expected),
  `dist files: expected ${expected.join(', ')}; found ${actual.join(', ')}`,
);

function checkCommon(file: string, output: string, matches: string[], connects: string[]): void {
  const m = parseMeta(join(dist, file));
  check(one(m, 'version') === pkg.version, `${file}: @version ${one(m, 'version')} != ${pkg.version}`);
  check(one(m, 'storageName') === 'tradecat', `${file}: @storageName must be tradecat`);
  check(one(m, 'updateURL') === `${RELEASE}${output}`, `${file}: wrong @updateURL`);
  check(one(m, 'downloadURL') === `${RELEASE}${output}`, `${file}: wrong @downloadURL`);
  check(sameSet(meta(m, 'match'), matches), `${file}: @match does not match the manifest`);
  check(sameSet(meta(m, 'connect'), connects), `${file}: @connect does not match the manifest`);
  for (const grant of ['GM_getValue', 'GM_setValue', 'GM_xmlhttpRequest', 'GM_registerMenuCommand']) {
    check(meta(m, 'grant').includes(grant), `${file}: missing @grant ${grant}`);
  }
}

for (const site of EXCHANGE_SITES) {
  const file = site.output;
  const source = readFileSync(join(dist, file), 'utf8');
  checkCommon(file, site.output, site.matches, siteConnects(site));

  // Other exchanges' unique hosts/API names must not appear in this bundle.
  for (const other of EXCHANGE_SITES) {
    if (other.id === site.id) continue;
    for (const host of other.connects) {
      if (siteConnects(site).includes(host)) continue;
      check(!source.includes(host), `${file}: contains another exchange's host ${host}`);
    }
  }

  const bodyBytes = Buffer.byteLength(source);
  check(
    bodyBytes < 120_000,
    `${file}: ${(bodyBytes / 1024).toFixed(1)} kB looks like the full bundle; code split regressed`,
  );
}

checkCommon(FULL_OUTPUT, FULL_OUTPUT, fullMatches(), fullConnects());
check(one(parseMeta(join(dist, RATE_UPDATER_OUTPUT)), 'version') === pkg.version, `${RATE_UPDATER_OUTPUT}: wrong version`);

if (failures.length > 0) {
  console.error(`check-dist failed (${failures.length}):`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}

console.log(`check-dist: ${expected.length} scripts match the manifest, metadata and split.`);
