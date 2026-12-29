import { ARM_CENTER, at, CENTER, clamp, LEG_INNER, mix, type Point, TORSO } from './body.ts';
import type { Category } from './outfit';

/** Which pixels of a cutout belong to the garment, row by row. */
export type Mask = { isInside: Uint8Array; width: number; height: number };

/** One line across the garment, and where that line goes on the body. */
type Line = { from: [Point, Point]; to: [Point, Point] };
type Run = [left: number, right: number];

/** Triangles that bend a photo onto the body. `texture` is in fractions of the photo's size. */
export type Mesh = { points: Point[]; texture: Point[]; indices: number[] };

// Shoulder and arm from outside, sleeves follow it so that shoulders stay round.
const ARM_OUTER = [[84, 28], [88, 40], [92, 46], [98, 50], [112, 54], [126, 56], [140, 57]];
const LEG_OUTER = [[270, 40], [294, 39], [336, 36], [392, 31], [434, 32], [476, 28], [524, 22]];
const COLLAR_Y = 81;
const SHOULDER_Y = 92;
const ARMPIT_Y = 136;
const WRIST_Y = 268;
const WAIST_Y = 200;
const CROTCH_Y = 280;
const ANKLE_Y = 526;

const LINES = 28;
/** Every line of a mesh has one point more than this. */
export const COLUMNS = 8;

/** Turns lines into a grid of triangles. */
function toMesh(lines: Line[], { width, height }: Mask): Mesh {
  const mesh: Mesh = { points: [], texture: [], indices: [] };
  lines.forEach(({ from, to }, row) => {
    for (let column = 0; column <= COLUMNS; column++) {
      // Slightly past both ends, so the photo's own soft edge is what shows.
      const share = mix(-0.03, 1.03, column / COLUMNS);
      mesh.points.push({ x: mix(to[0].x, to[1].x, share), y: mix(to[0].y, to[1].y, share) });
      mesh.texture.push({
        x: mix(from[0].x, from[1].x, share) / width,
        y: mix(from[0].y, from[1].y, share) / height,
      });
      if (row === 0 || column === 0) continue;
      const corner = row * (COLUMNS + 1) + column;
      const above = corner - COLUMNS - 1;
      mesh.indices.push(above - 1, above, corner - 1, above, corner, corner - 1);
    }
  });
  return mesh;
}

/** The stretches of garment in each row, ignoring specks. */
function readRuns({ isInside, width, height }: Mask) {
  return Array.from({ length: height }, (_, y) => {
    const runs: Run[] = [];
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const isOn = x < width && isInside[y * width + x] === 1;
      if (isOn && start < 0) start = x;
      if (!isOn && start >= 0) {
        if (x - start > width * 0.015) runs.push([start, x]);
        start = -1;
      }
    }
    return runs;
  });
}

/** The part of a row around the middle, without separate sleeves. Bridges a front that hangs open. */
function middleRun(runs: Run[], width: number): Run | null {
  const middle = width / 2;
  const joined: Run[] = [];
  for (const [left, right] of runs) {
    const last = joined[joined.length - 1];
    const isFrontGap = last && Math.abs((last[1] + left) / 2 - middle) < width * 0.08 && left - last[1] < width * 0.3;
    if (isFrontGap) last[1] = right;
    else joined.push([left, right]);
  }
  const away = ([left, right]: Run) => Math.max(0, left - middle, middle - right);
  return joined.sort((a, b) => away(a) - away(b))[0] ?? null;
}

const lineNumbers = Array.from({ length: LINES + 1 }, (_, index) => index / LINES);
const across = (y: number, left: number, right: number): [Point, Point] => [{ x: left, y }, { x: right, y }];

/** Tops, dresses and coats: the middle follows shoulders, waist and hips, the sleeves turn down along the arms. */
function drapeUpper(mask: Mask, category: Category): Mesh[] {
  const { isInside, width, height } = mask;
  const rows = readRuns(mask);
  const middle = width / 2;
  const runs = rows.map((row, y): Run | null => {
    // A neckline splits the first rows into two shoulders, both belong to the middle.
    if (y < height * 0.12 && row.length > 0) return [row[0][0], row[row.length - 1][1]];
    return middleRun(row, width);
  });
  // Cuffs may hang lower than the hem, so the garment ends where its middle does.
  const isMiddle = (run: Run | null) => run !== null && run[0] <= middle && run[1] >= middle;
  const lastRow = Math.max(1, height - 1 - [...runs].reverse().findIndex(isMiddle));

  // The middle of nine rows counts, so one stray pixel cannot glue a sleeve to the body.
  const reaches = ([-1, 1] as const).map((side) => {
    const raw = runs.map((run) => (run ? Math.max(0, side === 1 ? run[1] - middle : middle - run[0]) : 0));
    return raw.map((_, y) => {
      const around = raw.slice(Math.max(0, y - 4), y + 5).sort((a, b) => a - b);
      return around[Math.floor(around.length / 2)];
    });
  });
  /** How far the middle part reaches to one side of the center, in row `y`. */
  const reach = (side: -1 | 1, y: number) =>
    reaches[side === 1 ? 1 : 0][clamp(Math.round(y), 0, height - 1)];

  // Going up, the row where the sleeve joins is where the middle part suddenly gets wider.
  const step = Math.max(2, Math.round(height * 0.03));
  const armpits = ([-1, 1] as const).map((side) => {
    let best = { y: 0, jump: 0 };
    for (let y = Math.round(height * 0.15); y < height * 0.55; y++) {
      const below = reach(side, y + step);
      const jump = (reach(side, y) - below) / Math.max(below, width * 0.1);
      if (jump > best.jump) best = { y: y + step, jump };
    }
    return best.jump > 0.12 ? best.y : null;
  });
  const found = armpits.filter((y) => y !== null);
  const hasSleeves = found.length > 0;
  const chest = (side: -1 | 1) =>
    lineNumbers.reduce((most, share) => Math.max(most, reach(side, mix(0.1, 0.35, share) * height)), 0);
  const armpit = hasSleeves
    ? Math.max(...found)
    : Math.min(height * 0.3, (chest(-1) + chest(1)) / 2);
  const seams = ([-1, 1] as const).map((side) => (hasSleeves ? reach(side, armpit + 1) : chest(side)));
  const seam = Math.max(1, (seams[0] + seams[1]) / 2);

  // Where the shoulder line ends and the side of the garment begins.
  const corner = hasSleeves
    ? clamp(
        rows.findIndex((_, y) => reach(-1, y) > seams[0] * 0.95 && reach(1, y) > seams[1] * 0.95),
        1,
        armpit * 0.6,
      )
    : armpit * 0.2;

  const isCoat = category === 'outerwear' || category === 'jacket';
  const ease = isCoat ? 7 : 3;
  // A coat whose sleeves lie against its sides is one shape: it covers the arms too.
  const coversArms = isCoat && !hasSleeves;
  const bodyHalf = (y: number) => (coversArms ? at(ARM_CENTER, y) + 9 : at(TORSO, y)) + ease;
  const scale = bodyHalf(ARMPIT_Y) / seam;
  // The mannequin is slimmer than people are, so lengths grow more than widths.
  const length = (lastRow - armpit) * scale * (category === 'dress' ? 1.2 : category === 'outerwear' ? 1.35 : 1.7);
  const [shortest, longest] =
    category === 'dress' ? [300, 520] : category === 'outerwear' ? [235, 450] : [205, 292];
  const hem = clamp(ARMPIT_Y + length, shortest, longest);

  const body = lineNumbers.map((share): Line => {
    const y = share * lastRow;
    const isAbove = y < armpit;
    const toY = isAbove
      ? y < corner
        ? mix(COLLAR_Y, SHOULDER_Y, y / corner)
        : mix(SHOULDER_Y, ARMPIT_Y, (y - corner) / (armpit - corner))
      : mix(ARMPIT_Y, hem, (y - armpit) / Math.max(1, lastRow - armpit));
    const ends = ([-1, 1] as const).map((side, index) => {
      const own = isAbove && hasSleeves ? Math.min(reach(side, y), seams[index]) : reach(side, y);
      if (isAbove) {
        const full = Math.min(at(ARM_OUTER, toY) + ease / 2, mix(45 + ease / 2, bodyHalf(ARMPIT_Y), y / armpit));
        return { from: middle + side * own, to: CENTER + side * Math.min(own / seam, 1.1) * full };
      }
      // Extra fabric is taken in around the waist and hangs free below the hips.
      const fitted = bodyHalf(toY);
      const spare = Math.max(0, own * scale - fitted);
      const kept = spare * (coversArms ? 0.35 : mix(0.35, 1, clamp((toY - 200) / 70, 0, 1)));
      return { from: middle + side * own, to: CENTER + side * (fitted + kept) };
    });
    return { from: across(y, ends[0].from, ends[1].from), to: across(toY, ends[0].to, ends[1].to) };
  });

  const sleeves = hasSleeves
    ? ([-1, 1] as const).flatMap((side, index) => {
        // Sleeve pixels, as distances out from the center, whichever side it is.
        const pixels: Point[] = [];
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            if (isInside[y * width + x] === 0) continue;
            const out = side * (x + 0.5 - middle);
            if (out > seams[index] && (y < armpit || out > reach(side, y) + 1)) pixels.push({ x: out, y });
          }
        }
        if (pixels.length < width * height * 0.01) return [];
        return [drapeSleeve(side, pixels, { x: seams[index], y: armpit / 2 })];
      })
    : [];

  /** Lines across the sleeve, from the shoulder to the cuff, laid across the arm. */
  function drapeSleeve(side: -1 | 1, pixels: Point[], start: Point): Mesh {
    const distance = (point: Point) => Math.hypot(point.x - start.x, point.y - start.y);
    const farthest = pixels.reduce((most, point) => Math.max(most, distance(point)), 0);
    const tip = pixels.filter((point) => distance(point) > farthest * 0.85);
    const end = {
      x: tip.reduce((sum, { x }) => sum + x, 0) / tip.length,
      y: tip.reduce((sum, { y }) => sum + y, 0) / tip.length,
    };
    // The sleeve bends at the elbow: two straight parts through the middle of the fabric.
    const toEnd = { x: end.x - start.x, y: end.y - start.y };
    const direct = Math.max(1, Math.hypot(toEnd.x, toEnd.y));
    const halfway = pixels.filter((point) => {
      const share = ((point.x - start.x) * toEnd.x + (point.y - start.y) * toEnd.y) / direct ** 2;
      return share > 0.4 && share < 0.6;
    });
    const elbow =
      halfway.length > 0
        ? {
            x: halfway.reduce((sum, { x }) => sum + x, 0) / halfway.length,
            y: halfway.reduce((sum, { y }) => sum + y, 0) / halfway.length,
          }
        : { x: start.x + toEnd.x / 2, y: start.y + toEnd.y / 2 };
    const part = (a: Point, b: Point) => {
      const size = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      return { from: a, size, x: (b.x - a.x) / size, y: (b.y - a.y) / size };
    };
    const upper = part(start, elbow);
    const lower = part(elbow, end);

    // `t` runs along the sleeve, `u` across it, positive on the outside.
    const spots = pixels.map((point) => {
      const measure = (piece: typeof upper) => {
        const x = point.x - piece.from.x;
        const y = point.y - piece.from.y;
        return { t: x * piece.x + y * piece.y, u: x * piece.y - y * piece.x };
      };
      const above = measure(upper);
      const below = measure(lower);
      const isLower = below.t > 0 && (above.t > upper.size || Math.abs(below.u) < Math.abs(above.u));
      return isLower ? { t: upper.size + below.t, u: below.u } : { t: Math.min(above.t, upper.size), u: above.u };
    });
    const lengths = spots.map(({ t }) => t).sort((a, b) => a - b);
    const from = lengths[Math.floor(lengths.length * 0.01)];
    const to = lengths[Math.floor(lengths.length * 0.99)];
    const count = 16;
    const acrossSleeve: number[][] = Array.from({ length: count }, () => []);
    for (const { t, u } of spots) {
      acrossSleeve[clamp(Math.floor(((t - from) / (to - from || 1)) * count), 0, count - 1)].push(u);
    }
    const measured = acrossSleeve.flatMap((values, index) => {
      if (values.length < 2) return [];
      values.sort((a, b) => a - b);
      // Without the last few percent, a fold or a button does not count as width.
      const inner = values[Math.floor(values.length * 0.02)];
      const outer = values[Math.floor((values.length - 1) * 0.98)];
      return outer > inner ? [{ inner, outer, share: index / (count - 1) }] : [];
    });
    const filled = measured.map((slice, index) => {
      const near = measured.slice(Math.max(0, index - 1), index + 2);
      return {
        share: slice.share,
        inner: near.reduce((sum, { inner }) => sum + inner, 0) / near.length,
        outer: near.reduce((sum, { outer }) => sum + outer, 0) / near.length,
      };
    });
    const widths = filled.map((slice) => slice.outer - slice.inner).sort((a, b) => a - b);
    const usual = widths[Math.floor(widths.length / 2)] ?? 1;

    // Compared with its own width, so a bent or creased long sleeve does not pass for a short one.
    const isLong = pixels.length / usual ** 2 > 2.2 || to - from > height * 0.6;
    const cuff = isLong ? WRIST_Y : clamp(94 + (to - from) * scale * 1.35, 118, WRIST_Y);
    const room = clamp((usual / 2) * scale, 9, 13) + (isCoat ? 1.5 : 0);
    return toMesh(
      filled.map(({ inner, outer: outside, share }): Line => {
        const t = mix(from, to, share);
        const toY = mix(90, cuff, share);
        const half = room * clamp((outside - inner) / usual, 0.8, 1.1);
        // Lines turn gradually around the elbow, or they would cross each other there.
        const turn = clamp((t - upper.size) / (usual * 0.8) + 0.5, 0, 1);
        const along = { x: mix(upper.x, lower.x, turn), y: mix(upper.y, lower.y, turn) };
        const size = Math.hypot(along.x, along.y) || 1;
        const piece = t < upper.size ? upper : lower;
        const rest = t < upper.size ? t : t - upper.size;
        const place = (u: number) => ({
          x: middle + side * (piece.from.x + rest * piece.x + (u * along.y) / size),
          y: piece.from.y + rest * piece.y - (u * along.x) / size,
        });
        const center = at(ARM_CENTER, toY);
        const outer = toY < 140 ? Math.min(center + half, at(ARM_OUTER, toY) + ease / 2) : center + half;
        return {
          from: [place(inner), place(outside)],
          to: across(toY, CENTER + side * Math.min(center - half, outer - 4), CENTER + side * outer),
        };
      }),
      mask,
    );
  }

  return [...sleeves, toMesh(body, mask)];
}

/** Trousers, shorts and skirts: waist and hips first, then each leg on its own when they are apart. */
function drapeLower(mask: Mask): Mesh[] {
  const { width, height } = mask;
  const rows = readRuns(mask);
  const middle = width / 2;
  const ends = (y: number): Run => {
    const runs = rows[clamp(Math.round(y), 0, height - 1)];
    return runs.length > 0 ? [runs[0][0], runs[runs.length - 1][1]] : [middle, middle];
  };
  /** The gap between the legs in row `y`, if there is one. */
  const gap = (y: number): Run | null => {
    const runs = rows[clamp(Math.round(y), 0, height - 1)];
    const right = runs.findIndex(([start], index) => index > 0 && start > width * 0.3);
    return right > 0 && runs[right - 1][1] < width * 0.7 ? [runs[right - 1][1], runs[right][0]] : null;
  };
  // Going up from the hem, the crotch is where the gap closes.
  let crotch = height;
  for (let y = Math.floor(height * 0.97); y > height * 0.15 && gap(y); y--) crotch = y;
  const hasLegs = crotch < height * 0.95;

  const [waistLeft, waistRight] = ends(height * 0.04);
  const waist = Math.max(1, (waistRight - waistLeft) / 2);
  const scale = (at(TORSO, WAIST_Y) + 3) / waist;
  const isLong = hasLegs && height / (waist * 2) > 1.9;
  // The mannequin is slimmer than people are, so lengths grow more than widths.
  const hem = isLong ? ANKLE_Y : clamp(WAIST_Y + height * scale * 1.35, 268, ANKLE_Y);

  const outerHalf = (toY: number, own: number) => {
    const fitted = (toY < 270 ? at(TORSO, toY) : at(LEG_OUTER, toY)) + 3;
    return fitted + Math.max(0, own * scale - fitted) * mix(0.35, 1, clamp((toY - 210) / 60, 0, 1));
  };
  const line = (y: number, toY: number): Line => {
    // Centered row by row, so trousers photographed at an angle still hang straight.
    const [left, right] = ends(y);
    const half = outerHalf(toY, (right - left) / 2);
    return { from: across(y, left, right), to: across(toY, CENTER - half, CENTER + half) };
  };
  if (!hasLegs) {
    return [toMesh(lineNumbers.map((share) => line(share * (height - 1), mix(WAIST_Y, hem, share))), mask)];
  }

  const split = Math.min(CROTCH_Y, mix(WAIST_Y, hem, 0.75));
  const hips = toMesh(lineNumbers.map((share) => line(share * crotch, mix(WAIST_Y, split, share))), mask);
  const legs = ([-1, 1] as const).map((side) =>
    toMesh(
      lineNumbers.map((share): Line => {
        const y = mix(crotch, height - 1, share);
        const toY = mix(split, hem, share);
        const [left, right] = ends(y);
        const [gapLeft, gapRight] = gap(y) ?? [middle, middle];
        const outside = side === 1 ? right : left;
        const inside = side === 1 ? gapRight : gapLeft;
        const inner = Math.max(0, at(LEG_INNER, toY) - 3) * clamp((share - 0.06) * 6, 0, 1);
        const fitted = at(LEG_OUTER, toY) + 3;
        // Wide legs stay wide, measured across the leg so that spread legs do not count as width.
        const spare = Math.max(0, Math.abs(outside - inside) * scale - (fitted - inner)) * 0.7;
        const outer = share === 0 ? outerHalf(toY, (right - left) / 2) : fitted + spare;
        const from: [number, number] = [inside, outside];
        const to: [number, number] = [CENTER + side * inner, CENTER + side * outer];
        return { from: across(y, ...from), to: across(toY, ...to) };
      }),
      mask,
    ),
  );
  return [...legs, hips];
}

/** Bends a cutout onto the mannequin, in its 240 x 560 space. Null when it should stay flat. */
export function drape(mask: Mask, category: Category): Mesh[] | null {
  const covered = mask.isInside.reduce((sum, value) => sum + value, 0) / mask.isInside.length;
  // A photo that kept its background is a full rectangle: there is no outline to follow.
  if (category === 'shoes' || category === 'hat' || covered > 0.97 || covered < 0.1) return null;
  const isLower = category === 'bottom' || category === 'shorts' || category === 'skirt';
  return isLower ? drapeLower(mask) : drapeUpper(mask, category);
}

const median = (values: number[]) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

/** How long the sleeves are, the shorter one first, in widths of the garment's middle. 0 for a missing one. */
function sleeveLengths(mask: Mask) {
  const { isInside, width, height } = mask;
  const middles = readRuns(mask)
    .slice(Math.round(height * 0.5), Math.round(height * 0.85))
    .flatMap((runs) => middleRun(runs, width) ?? [])
    .reduce<[number[], number[]]>((sides, x, index) => (sides[index % 2].push(x), sides), [[], []]);
  const [left, right] = middles.map(median);
  const size = Math.max(1, right - left);
  const shoulder = height * 0.1;
  const lengths = [left, right].map((edge, index) => {
    const distances: number[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const out = index === 0 ? edge - x : x - edge;
        if (out > size * 0.06 && isInside[y * width + x] === 1) distances.push(Math.hypot(out, y - shoulder));
      }
    }
    if (distances.length < size * size * 0.03) return 0;
    // Not the farthest: a tilted hem sticks out as well, but only a little of it.
    return distances.sort((a, b) => a - b)[Math.floor(distances.length * 0.7)] / size;
  });
  return lengths.sort((a, b) => a - b);
}

/** Whether a cut out top has sleeves that end below the elbow. */
export function hasLongSleeves(mask: Mask) {
  const [shorter, longer] = sleeveLengths(mask);
  // The edge of the photo or a fold may have shortened one of them.
  return shorter > 0 && longer > 0.7;
}

/** The share of the height where two legs hang side by side, 0 when it is not a pair of trousers. */
function legShare(mask: Mask) {
  const { width, height } = mask;
  const areLegs = readRuns(mask).map((runs) =>
    runs.some(([start, end], index) => {
      if (index === 0) return false;
      const [otherStart, otherEnd] = runs[index - 1];
      const [thin, thick] = [end - start, otherEnd - otherStart].sort((a, b) => a - b);
      // Two cuffs below a hem are alike too, but far apart. A sleeve is thinner than the middle next to it.
      return thick < thin * 1.8 && start - otherEnd < width * 0.45;
    }),
  );
  const share = (from: number, to: number) => {
    const rows = areLegs.slice(Math.round(height * from), Math.round(height * to));
    return rows.filter(Boolean).length / Math.max(1, rows.length);
  };
  // Shoes are two apart from the very top.
  return share(0.65, 0.92) > 0.85 && share(0.03, 0.2) < 0.2 ? share(0, 1) : 0;
}

/**
 * What a cutout is, by its outline: a top has sleeves, trousers and shorts have legs. Null when unsure.
 * shortcut: a jacket passes for a top and zips and hoods go unseen, that takes a model that knows clothes.
 */
export function guessCategory(mask: Mask): Category | null {
  const covered = mask.isInside.reduce((sum, value) => sum + value, 0) / mask.isInside.length;
  // A photo that kept its background has no outline.
  if (covered > 0.97) return null;
  const legs = legShare(mask);
  if (legs > 0) return legs > 0.55 ? 'bottom' : 'shorts';
  return sleeveLengths(mask)[0] > 0.3 && mask.height < mask.width * 1.5 ? 'top' : null;
}
