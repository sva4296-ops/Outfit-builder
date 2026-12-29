import assert from 'node:assert/strict';
import { test } from 'node:test';

import { NO_ZOOM, zoomBy } from './zoom.ts';

const SIZE = { width: 300, height: 400 };
const STILL = { x: 0, y: 0 };

test('the point between the fingers stays in place', () => {
  const at = { x: 200, y: 100 };
  const { scale, x, y } = zoomBy(NO_ZOOM, 2, at, STILL, SIZE);
  assert.equal(scale, 2);
  assert.deepEqual({ x: at.x * scale + x, y: at.y * scale + y }, at);
});

test('zoom has limits and going back restores the whole picture', () => {
  assert.equal(zoomBy(NO_ZOOM, 50, STILL, STILL, SIZE).scale, 4);
  const zoomed = zoomBy(NO_ZOOM, 3, { x: 250, y: 350 }, STILL, SIZE);
  const { scale, x, y } = zoomBy(zoomed, 0.1, { x: 10, y: 10 }, STILL, SIZE);
  assert.ok(scale === 1 && Math.abs(x) === 0 && Math.abs(y) === 0);
});

test('the picture cannot be dragged out of its frame', () => {
  const zoomed = zoomBy(NO_ZOOM, 2, { x: 150, y: 200 }, STILL, SIZE);
  const far = zoomBy(zoomed, 1, STILL, { x: 999, y: -999 }, SIZE);
  assert.deepEqual(far, { scale: 2, x: 0, y: -400 });
});
