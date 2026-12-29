import assert from 'node:assert/strict';
import { test } from 'node:test';

import { seasonOf, suggestOutfits } from './suggest.ts';
import { WEIGHTS } from './suggest-config.ts';

const NOW = Date.UTC(2026, 9, 1);
const DAY = 24 * 60 * 60 * 1000;
const item = (id, category, color, more = {}) => ({
  id, label: id, category, kind: null, colors: [color], styles: [], seasons: [], pattern: 'plain', sketch: null, image: null, ...more,
});
const ask = (items, more = {}) => suggestOutfits(items, { style: 'casual', season: 'spring', now: NOW, ...more });
// Back to front, the order they are drawn in.
const ids = ({ suggestions }) => suggestions.map(({ outfit }) => outfit.map(({ id }) => id).join('+'));

const jeans = item('jeans', 'bottom', '#27374F');
const tee = item('tee', 'top', '#141414');
const sneakers = item('sneakers', 'shoes', '#FFFFFF');

test('the weights make 100', () => {
  assert.equal(Object.values(WEIGHTS).reduce((sum, weight) => sum + weight, 0), 100);
});

test('says which categories are missing, a dress stands in for top and bottom', () => {
  assert.deepEqual(ask([]).missing, ['top', 'bottom', 'shoes']);
  assert.deepEqual(ask([tee, sneakers]).missing, ['bottom']);
  assert.deepEqual(ids(ask([item('dress', 'dress', '#171716'), sneakers])), ['sneakers+dress']);
  assert.deepEqual(ids(ask([tee, jeans, sneakers])), ['sneakers+jeans+tee']);
});

test('keeps to the style and the season, untagged clothes go by their category', () => {
  const elegant = { ...tee, styles: ['elegant'] };
  assert.deepEqual(ask([elegant, jeans, sneakers]).missing, ['top']);
  assert.deepEqual(ask([{ ...tee, seasons: ['winter'] }, jeans, sneakers]).missing, ['top']);
  const hoodie = item('hoodie', 'hoodie', '#A9A9A6');
  assert.equal(ask([hoodie, jeans, sneakers]).suggestions.length, 1);
  assert.deepEqual(ask([hoodie, jeans, sneakers], { style: 'elegant' }).missing, ['top']);
  assert.deepEqual(ask([hoodie, jeans, sneakers], { season: 'summer' }).missing, ['top']);
});

test('an untagged garment goes by its kind before its category', () => {
  const layer = (kind) => item(kind, 'jacket', '#29292B', { kind });
  const worn = (kind, season) => ids(ask([tee, jeans, sneakers, layer(kind)], { season }))[0].includes(kind);
  assert.deepEqual([worn('puffer', 'winter'), worn('bomber', 'winter')], [true, false]);
  assert.deepEqual(ask([tee, item('joggers', 'bottom', '#141414', { kind: 'joggers' }), sneakers], { style: 'elegant' }).missing, ['bottom']);
});

test('one accent on neutrals beats clashing colors, and is explained', () => {
  const red = item('red', 'top', '#C0282C');
  const green = item('green', 'bottom', '#2E9E3A');
  const { suggestions } = ask([red, green, jeans, sneakers]);
  assert.deepEqual(ids({ suggestions }), ['sneakers+jeans+red', 'sneakers+green+red']);
  assert.equal(suggestions[0].palette, 'accent');
  assert.ok(suggestions[0].hue > 350 || suggestions[0].hue < 10);
  assert.equal(suggestions[1].palette, 'mixed');
});

test('names the other palettes', () => {
  const palette = (top, bottom) =>
    ask([item('a', 'top', top), item('b', 'bottom', bottom), sneakers]).suggestions[0].palette;
  assert.equal(palette('#C0282C', '#8A1D20'), 'monochrome');
  assert.equal(palette('#C0282C', '#D9822B'), 'analogous');
  assert.equal(palette('#1F5FD0', '#E07A1F'), 'complementary');
  assert.equal(palette('#FFFFFF', '#141414'), 'contrast');
  assert.equal(palette('#D8CBB2', '#E5DDCB'), 'neutral');
});

test('never two bold patterns', () => {
  const bold = { pattern: 'bold' };
  assert.deepEqual(ask([{ ...tee, ...bold }, { ...jeans, ...bold }, sneakers]), { suggestions: [], missing: [] });
  assert.equal(ask([{ ...tee, ...bold }, jeans, sneakers]).suggestions.length, 1);
});

test('clothes worn or suggested lately wait their turn', () => {
  const other = { ...tee, id: 'other' };
  for (const key of ['lastWornAt', 'lastSuggestedAt']) {
    assert.equal(ids(ask([{ ...tee, [key]: NOW - DAY }, other, jeans, sneakers]))[0], 'sneakers+jeans+other');
    const [first, second] = ask([{ ...tee, [key]: NOW - 30 * DAY }, other, jeans, sneakers]).suggestions;
    assert.equal(first.score, second.score);
  }
});

test('adds a coat in winter and leaves it out in summer', () => {
  const coat = item('coat', 'outerwear', '#8E8E8B');
  assert.deepEqual(ids(ask([tee, jeans, sneakers, coat], { season: 'winter' })), ['sneakers+jeans+tee+coat']);
  assert.deepEqual(ids(ask([tee, jeans, sneakers, coat], { season: 'summer' })), ['sneakers+jeans+tee']);
});

test('200 items give five different outfits, quickly', () => {
  const categories = ['top', 'bottom', 'top', 'bottom', 'shoes', 'outerwear', 'dress', 'jacket'];
  const items = Array.from({ length: 200 }, (_, index) =>
    item(`i${index}`, categories[index % 8], `#${((index * 7919 * 97) % 0xffffff).toString(16).padStart(6, '0')}`),
  );
  const start = performance.now();
  const { suggestions } = ask(items, { season: 'autumn' });
  assert.ok(performance.now() - start < 500);
  assert.equal(suggestions.length, 5);
  const bases = suggestions.map(({ outfit }) => outfit.find(({ category }) => category === 'top' || category === 'dress').id);
  assert.equal(new Set(bases).size, 5);
  assert.ok(suggestions.every(({ score }) => score >= 0 && score <= 100));
});

test('knows the season of a date', () => {
  const season = (month) => seasonOf(new Date(2026, month - 1, 15));
  assert.deepEqual([12, 2, 3, 5, 6, 8, 9, 11].map(season), [
    'winter', 'winter', 'spring', 'spring', 'summer', 'summer', 'autumn', 'autumn',
  ]);
});
