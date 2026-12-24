#!/usr/bin/env node
// Checks that every language catalogue in web/static/js/lang has the same
// keys, list lengths and placeholders as the English one, and that every key
// the client uses is there, and the order in which the language is chosen. Run by "make lint".
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

const root = join(dirname(new URL(import.meta.url).pathname), '..', 'web', 'static', 'js');
const { missingKeys, resolveLanguage } = await import(pathToFileURL(join(root, 'i18n.js')).href);
const en = (await import(pathToFileURL(join(root, 'lang', 'en.js')).href)).default;
const texts = (o, p = '') => new Map(Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[p + k, v]] : v && typeof v === 'object' && !Array.isArray(v) ? [...texts(v, `${p}${k}.`)] : [])));
const holes = (s) => [...new Set(s.match(/\{\w+\}/g))].sort().join();
let failed = false;
for (const f of readdirSync(join(root, 'lang'))) {
  if (!f.endsWith('.js') || f === 'en.js') continue;
  const other = (await import(pathToFileURL(join(root, 'lang', f)).href)).default;
  const problems = missingKeys(en, other);
  for (const [k, v] of texts(en)) {
    const o = texts(other).get(k);
    if (o !== undefined && holes(v) !== holes(o)) problems.push(`${k}: placeholders differ`);
  }
  if (problems.length) {
    failed = true;
    console.error(`${f}:`);
    for (const p of problems) console.error(`  ${p}`);
  }
}
for (const f of ['../index.html', ...readdirSync(root).filter((x) => x.endsWith('.js'))]) {
  const src = readFileSync(join(root, f), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  const keys = [...src.matchAll(/(?<![\w.$])t\(\s*'([^'\\]+)'|data-i18n(?:-html)?="([^"]+)"/g)].map((m) => m[1] || m[2]);
  for (const [, pairs] of src.matchAll(/data-i18n-attr="([^"]+)"/g)) keys.push(...pairs.split(';').map((x) => x.split(':')[1]));
  for (const k of keys) {
    if (k.split('.').reduce((o, x) => o?.[x], en) === undefined) { failed = true; console.error(`${f}: no text for ${k}`); }
  }
}
if (failed) process.exit(1);
const start = (saved, server, languages) => {
  Object.defineProperty(globalThis, 'navigator', { value: { languages }, configurable: true });
  globalThis.location = { search: '' };
  return resolveLanguage(saved, server);
};
assert.equal(start('en', 'sv', ['sv-SE']), 'en');
assert.equal(start('auto', 'en', ['fi', 'sv-SE', 'en']), 'sv');
assert.equal(start('auto', 'sv', ['en-GB', 'sv']), 'en');
assert.equal(start('auto', 'sv', ['fi', 'fr']), 'sv');
assert.equal(start('auto', 'auto', ['fi']), 'en');
console.log('i18n catalogues: ok');
