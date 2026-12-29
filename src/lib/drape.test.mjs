import assert from 'node:assert/strict';
import { test } from 'node:test';

import { drape, guessCategory, hasLongSleeves } from './drape.ts';

function mask(width, height, isGarment) {
  const isInside = Uint8Array.from({ length: width * height }, (_, pixel) =>
    isGarment(pixel % width, Math.floor(pixel / width)) ? 1 : 0,
  );
  return { isInside, width, height };
}
const spanAt = (mesh, y) => {
  const row = mesh.points.filter((point) => Math.abs(point.y - y) < 5).map(({ x }) => x);
  return [Math.min(...row), Math.max(...row)];
};

test('a T-shirt gets a sleeve on each arm and a middle that is narrower at the waist', () => {
  const isSleeve = (x, y) => y >= 10 && y < 45;
  const tee = mask(160, 140, (x, y) => (x >= 40 && x < 120) || isSleeve(x, y));
  const [left, right, body] = drape(tee, 'top');
  assert.ok(Math.max(...left.points.map(({ x }) => x)) < 120);
  assert.ok(Math.min(...right.points.map(({ x }) => x)) > 120);
  const [chestLeft, chestRight] = spanAt(body, 136);
  const [waistLeft, waistRight] = spanAt(body, 190);
  assert.ok(waistRight - waistLeft < chestRight - chestLeft);
  // Every sleeve hangs beside the body.
  for (const { y } of right.points) assert.ok(y >= 80 && y <= 270);
});

test('long trousers reach the ankles with a leg on each side', () => {
  const trousers = mask(60, 160, (x, y) => y < 45 || x < 26 || x >= 34);
  const [left, right] = drape(trousers, 'bottom');
  assert.equal(Math.max(...left.points.map(({ y }) => y)), 526);
  assert.ok(spanAt(left, 450)[1] < 120 && spanAt(right, 450)[0] > 120);
});

test('shoes and photos that kept their background stay flat', () => {
  assert.equal(drape(mask(100, 60, (x) => x < 45 || x > 55), 'shoes'), null);
  assert.equal(drape(mask(100, 120, () => true), 'top'), null);
});

test('any outline gives finite points, however odd', () => {
  const shapes = [(x, y) => x === y || (x + y) % 5 === 0, (x, y) => y > 70, (x) => x < 30, (x, y) => (x - 50) ** 2 + (y - 60) ** 2 < 900];
  for (const shape of shapes) {
    for (const category of ['top', 'hoodie', 'bottom', 'shorts', 'skirt', 'dress', 'jacket', 'outerwear']) {
      for (const mesh of drape(mask(100, 120, shape), category) ?? []) {
        assert.ok(mesh.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
        assert.ok(mesh.texture.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
      }
    }
  }
});

test('a bent long sleeve still reaches the wrist, a T-shirt sleeve does not', () => {
  const isBody = (x) => x >= 60 && x < 130;
  // Out to the side, then folded down at the elbow.
  const isBentSleeve = (x, y) => {
    const out = Math.abs(x - 95);
    return (out >= 35 && out < 80 && y >= 8 && y < 26) || (out >= 62 && out < 80 && y >= 26 && y < 72);
  };
  const isShortSleeve = (x, y) => Math.abs(x - 95) < 65 && y >= 8 && y < 40;
  const top = (isSleeve) => mask(190, 120, (x, y) => isBody(x) || isSleeve(x, y));
  const cuff = (isSleeve) => {
    const [sleeve] = drape(top(isSleeve), 'top');
    return Math.max(...sleeve.points.map(({ y }) => y));
  };
  assert.equal(cuff(isBentSleeve), 268);
  assert.ok(cuff(isShortSleeve) < 190);
  assert.equal(hasLongSleeves(top(isBentSleeve)), true);
  assert.equal(hasLongSleeves(top(isShortSleeve)), false);
  assert.equal(hasLongSleeves(top(() => false)), false);
});

test('tells tops, trousers and shorts apart by their outline, and does not guess the rest', () => {
  const guess = (width, height, isGarment) => guessCategory(mask(width, height, isGarment));
  const isMiddle = (x) => x >= 40 && x < 120;
  assert.equal(guess(160, 140, (x, y) => isMiddle(x) || (y >= 8 && y < 45)), 'top');
  // Sleeves that hang below the hem are no trouser legs.
  assert.equal(guess(160, 150, (x, y) => (isMiddle(x) && y < 130) || (y >= 8 && (x < 28 || x >= 132)) || (y >= 8 && y < 30)), 'top');
  const lower = (height, crotch) => guess(80, height, (x, y) => y < crotch || x < 34 || x >= 46);
  assert.equal(lower(200, 60), 'bottom');
  assert.equal(lower(90, 50), 'shorts');
  assert.equal(guess(80, 100, () => true), null);
  assert.equal(guess(100, 100, (x, y) => x > 50 - y / 2 && x < 50 + y / 2), null);
  // A pair of shoes.
  assert.equal(guess(120, 70, (x) => x < 50 || x >= 70), null);
});
