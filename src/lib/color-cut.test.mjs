import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cutOutByColor, garmentColors } from './color-cut.ts';

/** A 200 x 200 photo painted by `colorAt`, with some camera noise. */
function photo(colorAt) {
  const data = new Uint8Array(200 * 200 * 4);
  for (let y = 0; y < 200; y++) {
    for (let x = 0; x < 200; x++) {
      const noise = ((x * 7 + y * 13) % 11) - 5;
      data.set([...colorAt(x, y).map((channel) => channel + noise), 255], (y * 200 + x) * 4);
    }
  }
  return { data, width: 200, height: 200 };
}
const isShirt = (x, y) => x >= 50 && x < 150 && y >= 40 && y < 160;
// A light sheet that gets darker towards one side.
const sheet = (x) => [225 - x / 4, 220 - x / 4, 210 - x / 4];

test('cuts a garment out of an unevenly lit sheet, cropped to it', () => {
  const cut = cutOutByColor(photo((x, y) => (isShirt(x, y) ? [40, 60, 120] : sheet(x))));
  assert.deepEqual([cut.width, cut.height], [100, 120]);
  const middle = (60 * 100 + 50) * 4;
  assert.equal(cut.data[middle + 3], 255);
  assert.ok(cut.data[middle + 2] > 100);
});

test('keeps both shoes, drops a crumb', () => {
  const isShoe = (x, y) => y > 80 && y < 140 && ((x > 40 && x < 80) || (x > 120 && x < 160));
  const isCrumb = (x, y) => x > 10 && x < 14 && y > 10 && y < 14;
  const cut = cutOutByColor(photo((x, y) => (isShoe(x, y) || isCrumb(x, y) ? [20, 20, 20] : sheet(x))));
  assert.deepEqual([cut.width, cut.height], [119, 59]);
});

test('gives up when the garment cannot be told from the background', () => {
  assert.equal(cutOutByColor(photo((x) => sheet(x))), null);
});

test('in a busy photo it takes the garment in the middle, not the floor or the dark things around', () => {
  const isSweater = (x, y) => x >= 50 && x < 150 && y >= 70 && y < 150;
  const cut = cutOutByColor(
    photo((x, y) => {
      if (isSweater(x, y)) return [25, 25, 28];
      if (y > 170) return x % 20 < 10 ? [170, 120, 80] : [140, 95, 60];
      if (y < 40) return x < 90 ? [20, 20, 22] : [180, 180, 185];
      return [225, 222, 215];
    }),
  );
  assert.ok(Math.abs(cut.box.left - 50) <= 1 && Math.abs(cut.box.top - 70) <= 1);
  assert.ok(Math.abs(cut.width - 100) <= 2 && Math.abs(cut.height - 80) <= 2);
});

test('reads the colors of the garment only, most common first', () => {
  const cut = cutOutByColor(photo((x, y) => (isShirt(x, y) ? (y < 120 ? [40, 60, 120] : [190, 40, 40]) : sheet(x))));
  const colors = garmentColors(cut);
  assert.equal(colors.length, 2);
  assert.ok(colors[0][2] > 100 && colors[0][0] < 60);
  assert.ok(colors[1][0] > 170 && colors[1][2] < 60);
});
