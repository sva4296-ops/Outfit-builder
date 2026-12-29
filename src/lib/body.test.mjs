import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { at, fitSvgToBody, fitToBody, getBodyMetrics, TORSO } from './body.ts';

const bodies = ['female', 'male'].flatMap((sex) =>
  ['slim', 'average', 'athletic', 'full'].flatMap((build) =>
    [[0, 0], [120, 250], [150, 45], [170, 65], [185, 110], [220, 30], [999, 999]].map(([heightCm, weightKg]) =>
      getBodyMetrics({ sex, build, heightCm, weightKg }),
    ),
  ),
);

test('every body fits its frame and keeps points in order from the middle outwards', () => {
  for (const body of bodies) {
    for (let y = 0; y <= 556; y += 4) {
      let last = 0;
      for (let out = 1; out <= 74; out++) {
        const right = fitToBody({ x: 120 + out, y }, body);
        const left = fitToBody({ x: 120 - out, y }, body);
        assert.ok(right.x > 120 + last - 1e-9, `order at ${out}, ${y}`);
        assert.ok(Math.abs(right.x + left.x - 240) < 1e-9);
        assert.ok(right.y >= 0 && right.y <= 560);
        last = right.x - 120;
      }
      // `reach` is what the canvas is framed to, 96 is its smallest half width.
      assert.ok(last <= Math.max(96, body.reach), `${last} at ${y}`);
    }
  }
});

test('more weight is wider, more height is taller, build shapes the shoulders', () => {
  const base = { sex: 'male', build: 'average', heightCm: 175, weightKg: 70 };
  const waist = (profile) => fitToBody({ x: 120 + at(TORSO, 190), y: 190 }, getBodyMetrics(profile)).x;
  const top = (profile) => fitToBody({ x: 120, y: 5 }, getBodyMetrics(profile)).y;
  const shoulder = (profile) => fitToBody({ x: 163, y: 96 }, getBodyMetrics(profile)).x;
  assert.ok(waist({ ...base, weightKg: 95 }) > waist(base));
  assert.ok(top({ ...base, heightCm: 190 }) < top(base));
  assert.ok(shoulder({ ...base, build: 'athletic' }) > shoulder(base));
});

test('fits every command the drawings use, and the drawings use no others below the head', () => {
  const body = bodies[3];
  const fitted = fitSvgToBody('<path d="M120 99V269M86 216Q120 219 154 216Z"/><circle cx="123.5" cy="116" r="1.3"/>', body);
  assert.match(fitted, /d="M[\d. C]+M[\d. C]+Z"/);
  assert.doesNotMatch(fitted, /NaN/);

  const drawings = readFileSync(new URL('../data/sample-garments.ts', import.meta.url), 'utf8');
  const relative = [...drawings.matchAll(/ d="([^"]*)"/g)].filter(([, path]) => /[a-z]/.test(path));
  assert.equal(relative.length, 2);
});
