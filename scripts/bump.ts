/**
 * Version bump: package.json is the only version source. build.ts reads it for
 * every metadata block, so there is nothing else to edit.
 *
 *   bun run bump 0.5.0
 *
 * ScriptCat only offers an update when the remote @version changes, so the
 * release workflow must build and upload after this bump.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const next = process.argv[2];

if (!next || !/^\d+\.\d+\.\d+$/.test(next)) {
  console.error('usage: bun run bump <major.minor.patch>');
  process.exit(1);
}

const pkgPath = join(root, 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { version: string };
pkg.version = next;
writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);

console.log(`version -> ${next} (package.json only)`);

await import('../build.ts');
