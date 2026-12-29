import assert from 'node:assert/strict';
import { test } from 'node:test';

import { CATEGORIES, categoriesFor, outfitKey, placeOnBody, SLOTS, toggleGarment } from './outfit.ts';

const wear = (...categories) =>
  categories.reduce((outfit, category) => toggleGarment(outfit, { id: category, category }), []);

test('sorts back to front', () => {
  assert.equal(outfitKey(wear('outerwear', 'top', 'bottom', 'shoes')), 'shoes+bottom+top+outerwear');
});

test('a dress replaces top and bottom, and the other way round', () => {
  assert.equal(outfitKey(wear('shoes', 'top', 'bottom', 'outerwear', 'dress')), 'shoes+dress+outerwear');
  assert.equal(outfitKey(wear('shoes', 'dress', 'bottom')), 'shoes+bottom');
});

test('shorts, skirts and trousers replace each other, a jacket replaces a coat', () => {
  assert.equal(outfitKey(wear('bottom', 'top', 'shorts')), 'shorts+top');
  assert.equal(outfitKey(wear('top', 'shorts', 'skirt')), 'skirt+top');
  assert.equal(outfitKey(wear('skirt', 'top', 'dress')), 'dress');
  assert.equal(outfitKey(wear('hat', 'top', 'outerwear', 'jacket')), 'top+jacket+hat');
});

test('a shirt and a sweatshirt replace each other, a jacket still goes over both', () => {
  assert.equal(outfitKey(wear('top', 'jacket', 'hoodie')), 'hoodie+jacket');
  assert.equal(outfitKey(wear('hoodie', 'jacket', 'top')), 'top+jacket');
});

test('a male mannequin is not offered dresses and skirts', () => {
  const ids = categoriesFor('male');
  assert.ok(!ids.includes('dress') && !ids.includes('skirt'));
  assert.equal(ids.length, CATEGORIES.length - 2);
  assert.deepEqual(categoriesFor('female'), CATEGORIES);
  assert.deepEqual(categoriesFor(undefined), CATEGORIES);
});

test('one garment per category, tapping a worn one takes it off', () => {
  const first = { id: 'tee', category: 'top' };
  const second = { id: 'shirt', category: 'top' };
  assert.equal(outfitKey(toggleGarment([first], second)), 'shirt');
  assert.equal(outfitKey(toggleGarment([first], first)), '');
});

test('a photo keeps its proportions, stays in its box and is centered on the body', () => {
  assert.deepEqual(placeOnBody('top', { width: 1000, height: 1000 }), { x: 38, y: 78, width: 164, height: 164 });
  const tall = placeOnBody('bottom', { width: 200, height: 1000 });
  assert.equal(tall.height, 326);
  assert.equal(tall.x + tall.width / 2, 120);
});

test('every category has one place on the body', () => {
  assert.deepEqual(Object.values(SLOTS).flat(2).toSorted(), CATEGORIES.toSorted());
});
