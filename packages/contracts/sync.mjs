import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const source = await readFile(resolve(root, 'packages/contracts/index.mjs'), 'utf8');
const generated = `// Generated from packages/contracts/index.mjs. Do not edit directly.\n${source}`;
const targets = ['admin', 'api', 'control'].map((name) => resolve(root, `lambda/${name}/src/link-contracts.mjs`));
const check = process.argv.includes('--check');
for (const target of targets) {
  if (check) {
    const actual = await readFile(target, 'utf8').catch(() => null);
    // Compare without line endings so Windows checkouts (core.autocrlf) pass.
    if (actual?.replace(/\r\n/g, '\n') !== generated.replace(/\r\n/g, '\n')) throw new Error(`Outdated generated contract: ${target}`);
  } else {
    await writeFile(target, generated);
  }
}
