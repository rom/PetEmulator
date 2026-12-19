#!/usr/bin/env node
// Checks that every language catalogue in web/static/js/lang has the same
// keys and list lengths as the English one. Run by "make lint".
import { pathToFileURL } from 'node:url';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname), '..', 'web', 'static', 'js');
const { missingKeys } = await import(pathToFileURL(join(root, 'i18n.js')).href);
const en = (await import(pathToFileURL(join(root, 'lang', 'en.js')).href)).default;
let failed = false;
for (const f of readdirSync(join(root, 'lang'))) {
  if (!f.endsWith('.js') || f === 'en.js') continue;
  const other = (await import(pathToFileURL(join(root, 'lang', f)).href)).default;
  const problems = missingKeys(en, other);
  if (problems.length) {
    failed = true;
    console.error(`${f}:`);
    for (const p of problems) console.error(`  ${p}`);
  }
}
if (failed) process.exit(1);
console.log('i18n catalogues: ok');
