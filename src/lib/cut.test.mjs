import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cutSvg, moveByCut } from './cut.ts';

// A shirt front and a right sleeve, in the space of the drawn mannequin.
const FRONT = '<path d="M71 90C71 150 71 200 71 264Q120 268 169 264C169 200 169 150 169 90Z" fill="#111111"/>';
const SLEEVE = '<path d="M166 92C180 95 190 200 198 270C190 272 184 273 180 272C178 220 170 160 166 140Z" fill="#111111"/>';
const LEG = '<path d="M121 206C140 206 150 206 153 206C156 300 155 400 153 520C145 520 138 520 133 520C131 400 126 300 121 286Z" fill="#111111"/>';

/** How far a drawing reaches to the right. */
const reach = (svg) => Math.max(...[...svg.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x]) => Number(x)));

test('loose is wider and slim is narrower, for the front, the sleeves and the legs', () => {
  for (const [svg, category] of [[FRONT, 'top'], [SLEEVE, 'hoodie'], [LEG, 'bottom']]) {
    const [slim, regular, loose] = ['slim', 'regular', 'loose'].map((cut) => reach(cutSvg(svg, category, cut)));
    assert.ok(slim < regular && regular < loose, `${category}: ${slim} ${regular} ${loose}`);
  }
});

test('a slim top still covers the body', () => {
  const xs = [...cutSvg(FRONT, 'top', 'slim').matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)]);
  const sides = xs.filter(([x, y]) => x > 140 && y > 150 && y < 260);
  // The drawn waist is 31 wide on each side.
  assert.ok(sides.length > 0 && sides.every(([x]) => x > 120 + 31));
});

test('the regular cut, other clothes and the collar stay as drawn', () => {
  assert.equal(cutSvg(FRONT, 'top'), FRONT);
  assert.equal(cutSvg(FRONT, 'dress', 'loose'), FRONT);
  assert.deepEqual(moveByCut({ x: 135, y: 82 }, 'top', 'loose'), { x: 135, y: 82 });
  assert.ok(moveByCut({ x: 145, y: 115 }, 'top', 'loose').x > 145);
});

test('the front of an open coat gets as long as its lining', () => {
  const coat = '<path d="M134 77C134 150 134 250 141 410C160 412 175 410 180 408C176 250 170 150 169 90Z" fill="#111111"/>';
  const bottom = (svg) => Math.max(...[...svg.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, , y]) => Number(y)));
  assert.ok(bottom(cutSvg(coat, 'outerwear', 'loose')) > 420);
});
