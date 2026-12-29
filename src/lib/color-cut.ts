export type Pixels = { data: Uint8Array; width: number; height: number };

// How far a pixel may be from a background color. Brightness counts half, so folds and soft shadows pass.
const TOLERANCE = 26;
// Colors on less of the photo's edge than this are a garment touching the edge, not the background.
const MIN_EDGE_SHARE = 0.1;
// Anything smaller than this is not the garment.
const MIN_PHOTO_SHARE = 0.03;

/** Brightness and two color channels, on a 0-255 scale. */
export function toYcc(data: Uint8Array, pixel: number): [number, number, number] {
  const r = data[pixel * 4];
  const g = data[pixel * 4 + 1];
  const b = data[pixel * 4 + 2];
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return [y, (b - y) * 0.564, (r - y) * 0.713];
}

function edgePixels(width: number, height: number) {
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(x, (height - 1) * width + x);
  for (let y = 1; y < height - 1; y++) edge.push(y * width, y * width + width - 1);
  return edge;
}

/** The colors that cover at least `minShare` of the given pixels, most common first. */
export function mainColors(data: Uint8Array, pixels: number[], minShare: number) {
  const bins = new Map<string, { count: number; sum: [number, number, number] }>();
  for (const pixel of pixels) {
    const color = toYcc(data, pixel);
    const key = `${color[0] >> 5},${Math.round(color[1] / 12)},${Math.round(color[2] / 12)}`;
    const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] };
    bin.count += 1;
    color.forEach((channel, index) => (bin.sum[index] += channel));
    bins.set(key, bin);
  }
  return [...bins.values()]
    .filter(({ count }) => count >= pixels.length * minShare)
    .sort((a, b) => b.count - a.count)
    .map(({ count, sum }) => sum.map((channel) => channel / count));
}

export const difference = ([y, cb, cr]: number[], color: number[]) =>
  Math.hypot((y - color[0]) / 2, cb - color[1], cr - color[2]);

/** Visits everything connected to `start` that `accepts` lets through; it must refuse visited pixels. */
export function flood(start: number[], width: number, height: number, queue: Int32Array, accepts: (pixel: number) => boolean) {
  let length = 0;
  const visit = (pixel: number) => {
    if (accepts(pixel)) queue[length++] = pixel;
  };
  start.forEach(visit);
  for (let next = 0; next < length; next++) {
    const pixel = queue[next];
    const x = pixel % width;
    if (x > 0) visit(pixel - 1);
    if (x < width - 1) visit(pixel + 1);
    if (pixel >= width) visit(pixel - width);
    if (pixel < width * (height - 1)) visit(pixel + width);
  }
  return length;
}

/** The part of the photo where the user points the camera. */
function middlePixels(width: number, height: number) {
  const middle: number[] = [];
  for (let y = Math.floor(height * 0.42); y < height * 0.62; y++) {
    for (let x = Math.floor(width * 0.38); x < width * 0.62; x++) middle.push(y * width + x);
  }
  return middle;
}

/**
 * Marks whatever lies on a plain background, by spreading inwards from the photo's edges over
 * similar colors. Null when the garment does not come out in one place, away from the edges.
 */
function markOnPlainBackground({ data, width, height }: Pixels) {
  const total = width * height;
  const edge = edgePixels(width, height);
  const backgrounds = mainColors(data, edge, MIN_EDGE_SHARE);
  const queue = new Int32Array(total);

  // 0 = garment, 1 = background, 2 and up = separate pieces of garment.
  const labels = new Int32Array(total);
  flood(edge, width, height, queue, (pixel) => {
    if (labels[pixel] !== 0) return false;
    const color = toYcc(data, pixel);
    const isBackground = backgrounds.some((background) => difference(color, background) < TOLERANCE);
    if (isBackground) labels[pixel] = 1;
    return isBackground;
  });

  // Keep the big pieces, a pair of shoes has two, and drop crumbs.
  const sizes = [0, 0];
  for (let pixel = 0; pixel < total; pixel++) {
    if (labels[pixel] !== 0) continue;
    const label = sizes.length;
    const size = flood([pixel], width, height, queue, (other) => {
      if (labels[other] !== 0) return false;
      labels[other] = label;
      return true;
    });
    sizes.push(size);
  }
  const largest = sizes.reduce((a, b) => Math.max(a, b), 0);
  const isKept = Uint8Array.from(labels, (label) => (label > 1 && sizes[label] >= largest * 0.1 ? 1 : 0));

  const onEdge = edge.reduce((sum, pixel) => sum + isKept[pixel], 0);
  const kept = isKept.reduce((sum, value) => sum + value, 0);
  return onEdge < edge.length * 0.05 && kept > total * MIN_PHOTO_SHARE ? isKept : null;
}

/** Marks the garment in the middle of a busy photo: everything of its colors that hangs together. */
function markFromMiddle({ data, width, height }: Pixels) {
  const total = width * height;
  const middle = middlePixels(width, height);
  const garment = mainColors(data, middle, 0.08);
  const others = mainColors(data, edgePixels(width, height), 0.03).filter((color) =>
    garment.every((own) => difference(color, own) >= TOLERANCE),
  );
  const isAlike = new Uint8Array(total);
  for (let pixel = 0; pixel < total; pixel++) {
    const color = toYcc(data, pixel);
    const own = Math.min(...garment.map((other) => difference(color, other)));
    if (own < TOLERANCE * 1.3 && others.every((other) => difference(color, other) > own)) isAlike[pixel] = 1;
  }

  // Cables and gaps thinner than this do not connect the garment to the things around it.
  const reach = Math.max(1, Math.round(Math.max(width, height) / 160));
  const isSolid = shrink(isAlike, width, reach);
  const isCore = new Uint8Array(total);
  flood(middle, width, height, new Int32Array(total), (pixel) => {
    if (isSolid[pixel] === 0 || isCore[pixel] === 1) return false;
    isCore[pixel] = 1;
    return true;
  });
  const isKept = grow(isCore, width, reach);

  // Prints and logos inside the garment are not background.
  const isOutside = new Uint8Array(total);
  flood(edgePixels(width, height), width, height, new Int32Array(total), (pixel) => {
    if (isKept[pixel] === 1 || isOutside[pixel] === 1) return false;
    isOutside[pixel] = 1;
    return true;
  });
  return isKept.map((kept, pixel) => (kept === 1 || isOutside[pixel] === 0 ? 1 : 0));
}

/** Spreads marked pixels by `reach` in every direction. */
export function grow(marked: Uint8Array, width: number, reach: number) {
  let current = marked;
  for (const step of [1, width]) {
    const next = new Uint8Array(marked.length);
    for (let pixel = 0; pixel < marked.length; pixel++) {
      if (current[pixel] === 0) continue;
      for (let offset = -reach; offset <= reach; offset++) {
        const other = pixel + offset * step;
        const isSameLine = step === width || Math.floor(other / width) === Math.floor(pixel / width);
        if (isSameLine && other >= 0 && other < marked.length) next[other] = 1;
      }
    }
    current = next;
  }
  return current;
}

const invert = (marked: Uint8Array) => marked.map((value) => 1 - value);
const shrink = (marked: Uint8Array, width: number, reach: number) =>
  invert(grow(invert(marked), width, reach));

export type Box = { left: number; top: number; width: number; height: number };
/** A cut out garment, and where it was in the photo. */
export type ColorCut = Pixels & { box: Box };

/**
 * Cuts a garment out by color alone. Null when that leaves nothing believable. `data` is RGBA.
 * shortcut: a garment in the background's color, or one with many colors in a busy photo, needs the
 * phone's model.
 */
export function cutOutByColor(pixels: Pixels): ColorCut | null {
  const { data, width, height } = pixels;
  const marked = markOnPlainBackground(pixels) ?? markFromMiddle(pixels);
  const isKept = (pixel: number) => marked[pixel] === 1;
  const total = width * height;

  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  let kept = 0;
  for (let pixel = 0; pixel < total; pixel++) {
    if (!isKept(pixel)) continue;
    const x = pixel % width;
    const y = (pixel - x) / width;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    kept += 1;
  }
  if (kept < total * MIN_PHOTO_SHARE || kept > total * 0.9) return null;

  const cutWidth = right - left + 1;
  const cutHeight = bottom - top + 1;
  const cut = new Uint8Array(cutWidth * cutHeight * 4);
  for (let y = 0; y < cutHeight; y++) {
    for (let x = 0; x < cutWidth; x++) {
      const pixel = (y + top) * width + x + left;
      if (!isKept(pixel)) continue;
      // The outermost pixels are mixed with the background, so they fade out.
      let around = 0;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const nextX = x + left + dx;
        const nextY = y + top + dy;
        const isInside = nextX >= 0 && nextX < width && nextY >= 0 && nextY < height;
        if (!isInside || isKept(nextY * width + nextX)) around += 1;
      }
      const target = (y * cutWidth + x) * 4;
      cut.set(data.subarray(pixel * 4, pixel * 4 + 3), target);
      cut[target + 3] = around === 4 ? 255 : around * 40;
    }
  }
  const box = { left, top, width: cutWidth, height: cutHeight };
  return { data: cut, width: cutWidth, height: cutHeight, box };
}

/** Up to three clearly different colors of a cut out garment as [r, g, b], most common first. */
export function garmentColors({ data, width, height }: Pixels): number[][] {
  const opaque: number[] = [];
  for (let pixel = 0; pixel < width * height; pixel++) if (data[pixel * 4 + 3] > 200) opaque.push(pixel);
  // A photo that kept its background is opaque everywhere, there only the middle is garment.
  const pixels = opaque.length > width * height * 0.97 ? middlePixels(width, height) : opaque;
  const distinct: number[][] = [];
  for (const color of mainColors(data, pixels, 0.06)) {
    if (distinct.every((other) => difference(color, other) >= TOLERANCE)) distinct.push(color);
  }
  return distinct.slice(0, 3).map(([y, cb, cr]) => {
    const r = y + cr / 0.713;
    const b = y + cb / 0.564;
    return [r, (y - 0.299 * r - 0.114 * b) / 0.587, b];
  });
}
