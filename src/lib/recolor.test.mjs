import assert from 'node:assert/strict';
import { test } from 'node:test';

import { recolor } from './recolor.ts';

const shirt = '<path fill="#FFFFFF" stroke="#C9C9C9"/><path fill="none"/>';

test('the fabric gets the new color and seams stay visible on light and dark clothes', () => {
  assert.equal(recolor(shirt, '#FFFFFF', '#F0E0D0'), '<path fill="#F0E0D0" stroke="#BAAA9A"/><path fill="none"/>');
  assert.equal(recolor(shirt, '#FFFFFF', '#101010'), '<path fill="#101010" stroke="#464646"/><path fill="none"/>');
});
