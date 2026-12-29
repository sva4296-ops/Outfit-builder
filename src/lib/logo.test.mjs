import assert from 'node:assert/strict';
import { test } from 'node:test';

import { findLogo } from './logo.ts';

const BLACK = [25, 25, 28];
const WHITE = [235, 235, 235];

/** A cut out sweater, 300 x 300: a middle between x 90 and 210, and sleeves. `print` paints on it. */
function sweater(print) {
  const data = new Uint8Array(300 * 300 * 4);
  for (let y = 0; y < 300; y++) {
    for (let x = 0; x < 300; x++) {
      const out = Math.abs(x - 150);
      const isNeck = out < 22 && y < 12;
      const isMiddle = out < 60 && y < 290 && y > (out - 22) * 0.4;
      const sleeve = 60 + (y - 20) * 0.28;
      const isSleeve = y > 15 && y < 285 && out >= 60 && out > sleeve - 22 && out < sleeve + 18;
      if (isNeck || !(isMiddle || isSleeve)) continue;
      data.set([...(print(x, y) ?? BLACK), 255], (y * 300 + x) * 4);
    }
  }
  return { data, width: 300, height: 300 };
}
const isIn = (x, y, left, top, width, height) => x >= left && x < left + width && y >= top && y < top + height;

test('a small chest logo keeps its side and shape, without the fabric around it', () => {
  // Two bars, with fabric between them.
  const logo = findLogo(
    sweater((x, y) => (isIn(x, y, 170, 60, 16, 5) || isIn(x, y, 170, 68, 16, 5) ? WHITE : null)),
    'top',
  );
  const { pixels, box } = logo;
  assert.deepEqual([pixels.width, pixels.height], [18, 15]);
  assert.ok(box.left > 125 && box.left + box.width < 165 && box.top >= 105 && box.top < 150);
  const alpha = (x, y) => pixels.data[(y * pixels.width + x) * 4 + 3];
  assert.deepEqual([alpha(9, 3), alpha(9, 7), alpha(0, 0)], [255, 0, 0]);
});

test('a big print is found, also a dark one on a light sweater', () => {
  const print = findLogo(sweater((x, y) => (isIn(x, y, 115, 90, 70, 70) ? BLACK : WHITE)), 'hoodie');
  assert.ok(print.box.width > 40 && Math.abs(print.box.left + print.box.width / 2 - 120) < 4);
});

test('plain clothes, neck labels, zips and stripes have no logo', () => {
  const prints = [
    () => null,
    // A soft fold.
    (x, y) => (isIn(x, y, 120, 80, 12, 100) ? [70, 70, 73] : null),
    (x, y) => (isIn(x, y, 141, 14, 18, 14) ? WHITE : null),
    (x) => (Math.abs(x - 150) < 3 ? WHITE : null),
    (x, y) => (y % 40 < 12 ? WHITE : null),
  ];
  assert.deepEqual(prints.map((print) => findLogo(sweater(print), 'top')), [null, null, null, null, null]);
  assert.equal(findLogo(sweater((x, y) => (isIn(x, y, 170, 60, 16, 16) ? WHITE : null)), 'bottom'), null);
});
