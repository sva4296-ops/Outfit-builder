import { CENTER, clamp, mix, type Point } from './body.ts';
import { type Box, difference, flood, grow, mainColors, type Pixels, toYcc } from './color-cut.ts';
import { COLUMNS, drape } from './drape.ts';
import type { Category } from './outfit';

/** A logo without the fabric around it, and its place on the drawn mannequin. */
export type Logo = { pixels: Pixels; box: Box };

/** shortcut: only clothes for the upper body. Add trousers and hats when missed. */
export const canHaveLogo = (category: Category) => !['bottom', 'shorts', 'skirt', 'shoes', 'hat'].includes(category);

// How far from the fabric's color a logo is. Folds and shine stay closer.
const CONTRAST = 34;
// The drawn collars end here.
const BELOW_COLLAR_Y = 105;
// Rows of the outline used to find the middle of the garment.
const OUTLINE_SIZE = 160;

/** Shrinks the cutout's outline, bending it onto the body needs no detail. */
function outline({ data, width, height }: Pixels) {
  const scale = Math.min(1, OUTLINE_SIZE / Math.max(width, height));
  const size = { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  const isInside = Uint8Array.from({ length: size.width * size.height }, (_, pixel) => {
    const x = Math.min(width - 1, Math.floor(((pixel % size.width) + 0.5) / scale));
    const y = Math.min(height - 1, Math.floor((Math.floor(pixel / size.width) + 0.5) / scale));
    return data[(y * width + x) * 4 + 3] > 127 ? 1 : 0;
  });
  return { ...size, isInside };
}

/** The middle of the neckline: where the top edge dips between the shoulders, or else is highest. */
function readCollar({ data, width, height }: Pixels) {
  const tops = Array.from({ length: width }, (_, x) => {
    let y = 0;
    while (y < height && data[(y * width + x) * 4 + 3] <= 127) y += 1;
    return y;
  });
  // The highest point up to each column, from both sides.
  const fromLeft: number[] = [];
  tops.forEach((top, x) => fromLeft.push(Math.min(top, fromLeft[x - 1] ?? height)));
  const fromRight: number[] = [];
  for (let x = width - 1; x >= 0; x--) fromRight[x] = Math.min(tops[x], fromRight[x + 1] ?? height);
  const dips = tops.map((top, x) => top - Math.max(fromLeft[x], fromRight[x]));
  const deepest = dips.reduce((most, dip) => Math.max(most, dip), 0);
  const hasDip = deepest > height * 0.02;

  const isCollar = (x: number) => (hasDip ? dips[x] > deepest / 2 : tops[x] < height * 0.05);
  const columns = tops.map((_, x) => x).filter(isCollar);
  return columns.reduce((sum, x) => sum + x + 0.5, 0) / columns.length;
}

/** The garment without its sleeves, row by row: where it is in the photo and on the drawn mannequin. */
function readMiddle(pixels: Pixels, category: Category) {
  const meshes = drape(outline(pixels), category);
  if (!meshes) return null;
  // The sleeves come before it.
  const body = meshes[meshes.length - 1];
  const collar = readCollar(pixels);
  const ends = (points: Point[], row: number) => [points[row * (COLUMNS + 1)], points[row * (COLUMNS + 1) + COLUMNS]];
  const last = body.points.length / (COLUMNS + 1) - 1;
  return Array.from({ length: pixels.height }, (_, y) => {
    const isBelow = (row: number) => body.texture[row * (COLUMNS + 1)].y * pixels.height >= y;
    let row = 1;
    while (row < last && !isBelow(row)) row += 1;
    const [above, below] = [ends(body.texture, row - 1), ends(body.texture, row)];
    const [toAbove, toBelow] = [ends(body.points, row - 1), ends(body.points, row)];
    const share = (y / pixels.height - above[0].y) / (below[0].y - above[0].y || 1);
    const inside = clamp(share, 0, 1);
    const left = mix(above[0].x, below[0].x, inside) * pixels.width;
    const right = mix(above[1].x, below[1].x, inside) * pixels.width;
    const toY = mix(toAbove[0].y, toBelow[0].y, inside);
    return {
      isInside: share <= 1,
      left,
      right,
      // Clothes rarely lie straight: the chest hangs from the collar, the hem lies between the sides.
      center: mix(collar, (left + right) / 2, clamp((toY - 110) / 110, 0, 1)),
      scale: mix(toAbove[1].x - toAbove[0].x, toBelow[1].x - toBelow[0].x, inside) / (right - left || 1),
      toY,
    };
  });
}

/**
 * Finds the logo or print on the front of a cut out garment. Null for plain and patterned ones.
 * shortcut: only the largest one, find more when missed.
 */
export function findLogo(pixels: Pixels, category: Category): Logo | null {
  if (!canHaveLogo(category)) return null;
  const { data, width, height } = pixels;
  const rows = readMiddle(pixels, category);
  if (!rows) return null;

  const front: number[] = [];
  rows.forEach(({ isInside, left, right }, y) => {
    // Seams, sides and the background's leftovers are not part of the front.
    const margin = (right - left) * 0.07;
    if (!isInside) return;
    for (let x = Math.ceil(left + margin); x < right - margin; x++) {
      if (data[(y * width + x) * 4 + 3] > 200) front.push(y * width + x);
    }
  });
  const fabric = mainColors(data, front, 0.3)[0];
  if (!fabric) return null;

  const contrast = (pixel: number) => difference(toYcc(data, pixel), fabric);
  const isInk = new Uint8Array(width * height);
  for (const pixel of front) if (contrast(pixel) > CONTRAST) isInk[pixel] = 1;
  // Letters and stripes of one logo lie closer together than this.
  const isNear = grow(isInk, width, Math.max(1, Math.round(width / 60)));

  const queue = new Int32Array(width * height);
  const labels = new Int32Array(width * height);
  let best: { ink: number; label: number; box: Box } | null = null;
  let label = 0;
  for (const start of front) {
    if (isInk[start] === 0 || labels[start] !== 0) continue;
    label += 1;
    const own = label;
    const size = flood([start], width, height, queue, (pixel) => {
      if (isNear[pixel] === 0 || labels[pixel] !== 0) return false;
      labels[pixel] = own;
      return true;
    });
    let ink = 0;
    let [left, top, right, bottom] = [width, height, 0, 0];
    for (const pixel of queue.subarray(0, size)) {
      if (isInk[pixel] === 0) continue;
      const x = pixel % width;
      const y = (pixel - x) / width;
      ink += 1;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
    const box = { left, top, width: right - left, height: bottom - top };
    const row = rows[Math.floor((top + bottom) / 2)];
    // The label inside the neck, above the lowest point of the collar.
    const isInNeck = row.toY < 98 && Math.abs((left + right) / 2 - row.center) * row.scale < 25;
    // Zips, cords, rows of buttons and stripes are long, or as wide as the garment.
    const isLong = box.height > box.width * 4 || box.width > box.height * 9 || box.width > (row.right - row.left) * 0.78;
    const isSpeck = ink < front.length * 0.0004 || ink < box.width * box.height * 0.1;
    if (!isInNeck && !isLong && !isSpeck && ink > (best?.ink ?? 0)) best = { ink, label: own, box };
  }
  if (!best) return null;

  // One pixel more on each side, for the soft edge.
  const left = Math.max(0, best.box.left - 1);
  const top = Math.max(0, best.box.top - 1);
  const cut = {
    width: Math.min(width, best.box.left + best.box.width + 1) - left,
    height: Math.min(height, best.box.top + best.box.height + 1) - top,
  };
  const logo = new Uint8Array(cut.width * cut.height * 4);
  for (let index = 0; index < cut.width * cut.height; index++) {
    const pixel = (top + Math.floor(index / cut.width)) * width + left + (index % cut.width);
    if (labels[pixel] !== best.label) continue;
    logo.set(data.subarray(pixel * 4, pixel * 4 + 3), index * 4);
    logo[index * 4 + 3] = Math.round(clamp((contrast(pixel) / CONTRAST - 0.4) / 0.6, 0, 1) * 255);
  }

  const row = rows[Math.floor(top + cut.height / 2)];
  const size = { width: cut.width * row.scale, height: cut.height * row.scale };
  const box = { ...size, left: CENTER + (left - row.center) * row.scale, top: Math.max(BELOW_COLLAR_Y, row.toY - size.height / 2) };
  return { pixels: { data: logo, ...cut }, box };
}
