import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

import { en } from './en.ts';
import { ro } from './ro.ts';

const flatten = (value, path = '') =>
  typeof value === 'string'
    ? [[path, value]]
    : Object.entries(value).flatMap(([key, child]) => flatten(child, path ? `${path}.${key}` : key));
const slots = (text) => [...text.matchAll(/{{(\w+)}}/g)].map(([, name]) => name).sort();

test('both languages have the same texts with the same blanks', () => {
  const english = new Map(flatten(en));
  assert.equal(english.size, flatten(ro).length);
  for (const [path, text] of flatten(ro)) {
    assert.ok(english.get(path)?.trim(), path);
    assert.deepEqual(slots(english.get(path)), slots(text), path);
    assert.doesNotMatch(english.get(path), /[ăâîșț]/i, path);
  }
});

test('no Romanian text is left outside the translations', () => {
  const root = new URL('../', import.meta.url);
  const files = readdirSync(root, { recursive: true }).filter((file) => /\.tsx?$/.test(file) && !file.startsWith('locales'));
  assert.ok(files.length > 30);
  for (const file of files) {
    const source = readFileSync(new URL(file, root), 'utf8').replace("label: 'Română'", '');
    assert.doesNotMatch(source, /[ăâîșțĂÂÎȘȚ]/, file);
  }
});

test('every text is used', () => {
  const root = new URL('../', import.meta.url);
  const sources = readdirSync(root, { recursive: true })
    .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('locales'))
    .map((file) => readFileSync(new URL(file, root), 'utf8'))
    .join('\n');
  for (const [path] of flatten(ro)) {
    const group = path.split('.').slice(0, -1).join('.');
    assert.ok(sources.includes(`'${path}'`) || sources.includes(`\`${group}.\${`), path);
  }
});
