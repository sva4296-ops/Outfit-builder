export type Sex = 'female' | 'male';
export type Build = 'slim' | 'average' | 'athletic' | 'full';
export type Profile = { sex: Sex; heightCm: number; weightKg: number; build: Build; skinTone: string };

export type Point = { x: number; y: number };

// Half widths and centers of the drawn mannequin at some heights, measured on BODY_SVG around x = 120.
// All clothes are drawn for this body, `fitToBody` then moves body and clothes together.
export const CENTER = 120;
export const TORSO = [[82, 17], [92, 45], [126, 41], [154, 37], [190, 31], [210, 33], [238, 38], [266, 40], [294, 39], [336, 36], [392, 31], [434, 32], [476, 28], [524, 22]];
export const ARM_CENTER = [[92, 41], [112, 46], [140, 49], [196, 55], [238, 61], [280, 66]];
export const LEG_INNER = [[270, 1], [294, 5], [336, 8], [392, 11], [434, 13], [524, 13]];
const ARM_HALF = 8;
const CHIN_Y = 62;
const NECK_Y = 75;
const FLOOR_Y = 556;

export const mix = (a: number, b: number, share: number) => a + (b - a) * share;
export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Reads a [height, value] table at any height. */
export function at(table: number[][], y: number) {
  const next = table.findIndex(([height]) => height >= y);
  if (next === 0) return table[0][1];
  if (next === -1) return table[table.length - 1][1];
  const [y0, a] = table[next - 1];
  const [y1, b] = table[next];
  return mix(a, b, (y - y0) / (y1 - y0));
}

/** Like `at`, without corners where two stretches meet. */
function smoothAt(table: number[][], y: number) {
  const next = table.findIndex(([height]) => height >= y);
  if (next <= 0) return at(table, y);
  const [y0, a] = table[next - 1];
  const [y1, b] = table[next];
  const share = (y - y0) / (y1 - y0);
  return mix(a, b, share * share * (3 - 2 * share));
}

/** How one body differs from the drawn one. */
export type BodyMetrics = {
  /** Height below the neck, 1 is as drawn. */
  length: number;
  /** [height, factor] for the widths of neck, torso and legs. */
  widths: number[][];
  armWidth: number;
  /** How far the arms hang further out, so they clear the widest part of the body. */
  armShift: number;
  /** From the middle to the edge of the widest sleeve, for framing. */
  reach: number;
};

type Widths = { neck: number; shoulders: number; chest: number; waist: number; hips: number; thighs: number; calves: number; arms: number };

const BY_SEX: Record<Sex, Widths> = {
  female: { neck: 0.94, shoulders: 0.91, chest: 0.94, waist: 0.92, hips: 1.08, thighs: 1.05, calves: 1, arms: 0.9 },
  male: { neck: 1.12, shoulders: 1.08, chest: 1.08, waist: 1.12, hips: 0.98, thighs: 1.02, calves: 1.04, arms: 1.08 },
};
const BY_BUILD: Record<Build, Widths> = {
  slim: { neck: -0.04, shoulders: -0.04, chest: -0.06, waist: -0.07, hips: -0.06, thighs: -0.09, calves: -0.08, arms: -0.12 },
  average: { neck: 0, shoulders: 0, chest: 0, waist: 0, hips: 0, thighs: 0, calves: 0, arms: 0 },
  athletic: { neck: 0.16, shoulders: 0.12, chest: 0.13, waist: -0.02, hips: 0, thighs: 0.08, calves: 0.1, arms: 0.24 },
  full: { neck: 0.08, shoulders: 0.03, chest: 0.12, waist: 0.24, hips: 0.13, thighs: 0.12, calves: 0.08, arms: 0.12 },
};
// How much each part follows the weight.
const BY_WEIGHT: Widths = { neck: 0.25, shoulders: 0.16, chest: 0.42, waist: 0.72, hips: 0.5, thighs: 0.45, calves: 0.3, arms: 0.4 };

/** Extreme or half typed numbers are pulled back to where the drawing still looks like a person. */
export function getBodyMetrics({ sex, heightCm, weightKg, build }: Omit<Profile, 'skinTone'>): BodyMetrics {
  const height = clamp(heightCm, 145, 200);
  // Weight against a reference for that height: 0 is the reference, 1 the most the drawing shows.
  const reference = 22 * (height / 100) ** 2;
  const weight = clamp((weightKg / reference - 1) / 0.85, -0.3, 1);
  const width = (part: keyof Widths) =>
    clamp(BY_SEX[sex][part] + BY_BUILD[build][part] + weight * BY_WEIGHT[part], 0.75, 1.9);

  const widths = [
    [NECK_Y, width('neck')],
    [84, width('neck')],
    [94, width('shoulders')],
    [130, width('chest')],
    [192, width('waist')],
    [245, width('hips')],
    [285, mix(width('hips'), width('thighs'), 0.6)],
    [336, width('thighs')],
    [434, width('calves')],
    [505, 1],
  ];
  let armShift = 0;
  for (let y = 150; y <= 300; y += 5) armShift = Math.max(armShift, at(TORSO, y) * (smoothAt(widths, y) - 1));
  const drawnShift = Math.min(0, at(TORSO, 130) * (width('chest') - 1));
  const body = {
    length: mix(0.88, 1, (height - 145) / 55),
    widths,
    armWidth: width('arms'),
    armShift: armShift > 1 ? armShift : drawnShift,
    reach: 0,
  };
  // The cuffs of a loose coat, 93 from the middle, are the widest thing drawn.
  for (let y = 200; y <= 280; y += 10) body.reach = Math.max(body.reach, fitToBody({ x: CENTER + 93, y }, body).x - CENTER);
  return body;
}

/** Moves a point of the drawn mannequin, or of clothes drawn on it, to the same place on another body. */
export function fitToBody({ x, y }: Point, body: BodyMetrics): Point {
  const floorShift = (FLOOR_Y - NECK_Y) * (1 - body.length);
  const newY = y < NECK_Y ? y + floorShift : FLOOR_Y - (FLOOR_Y - y) * body.length;
  if (y <= CHIN_Y) return { x, y: newY };

  const side = x < CENTER ? -1 : 1;
  const out = Math.abs(x - CENTER);
  const torso = at(TORSO, y);
  const factor = mix(1, smoothAt(body.widths, y), clamp((y - CHIN_Y) / (NECK_Y - CHIN_Y), 0, 1));
  const newTorso = torso * factor;

  if (out <= torso) {
    // The gap between the legs closes a little as they get wider.
    const inner = y > 262 ? at(LEG_INNER, y) : 0;
    const newInner = clamp(inner - (newTorso - torso) * 0.5, inner * 0.2, inner * 1.6);
    const newOut = out < inner ? (out / inner) * newInner : mix(newInner, newTorso, (out - inner) / (torso - inner));
    return { x: CENTER + side * newOut, y: newY };
  }

  // Shoulders are one with the arms; further down the arms hang free beside the body.
  const armInner = Math.max(torso, at(ARM_CENTER, y) - ARM_HALF);
  const freedom = clamp((y - 130) / 60, 0, 1) * clamp((600 - y) / 270, 0, 1);
  const shift = mix(newTorso - torso, body.armShift, freedom * freedom * (3 - 2 * freedom));
  const newArmInner = Math.max(armInner + shift, newTorso + (armInner - torso) * 0.3);
  if (out < armInner) {
    return { x: CENTER + side * mix(newTorso, newArmInner, (out - torso) / (armInner - torso)), y: newY };
  }
  // Shoulders and hands grow less than arms, and nothing below them is an arm.
  const armShare = clamp((y - 86) / 70, 0, 1) * (1 - clamp((y - 255) / 30, 0, 1) * 0.8);
  const armWidth = mix(1, body.armWidth, armShare);
  return { x: CENTER + side * (newArmInner + (out - armInner) * armWidth), y: newY };
}

/** Fits a drawing to a body. */
export const fitSvgToBody = (svg: string, body: BodyMetrics) => moveSvg(svg, (point) => fitToBody(point, body));

/**
 * Moves every point of a drawing. Curves are cut into short pieces, so long seams bend too.
 * Knows the commands our drawings use: M, C, Q, V and Z. Relative ones only occur in the head,
 * which moves as a whole.
 */
export function moveSvg(svg: string, move: (point: Point) => Point) {
  const show = (point: Point) => {
    const { x, y } = move(point);
    return `${x.toFixed(1)} ${y.toFixed(1)}`;
  };
  const between = (a: Point, b: Point, share: number) => ({ x: mix(a.x, b.x, share), y: mix(a.y, b.y, share) });

  const fitPath = (path: string) => {
    let pen: Point = { x: 0, y: 0 };
    const curve = (one: Point, two: Point, end: Point) => {
      let points = [pen, one, two, end];
      let result = '';
      const pieces = Math.max(1, Math.ceil(Math.hypot(end.x - pen.x, end.y - pen.y) / 14));
      for (let left = pieces; left > 0; left--) {
        const [a, b, c, d] = points;
        const share = 1 / left;
        const ab = between(a, b, share);
        const bc = between(b, c, share);
        const cd = between(c, d, share);
        const abc = between(ab, bc, share);
        const bcd = between(bc, cd, share);
        const cut = between(abc, bcd, share);
        result += `C${show(ab)} ${show(abc)} ${show(cut)}`;
        points = [cut, bcd, cd, d];
      }
      pen = end;
      return result;
    };
    return path.replace(/([MCQV])([^A-Za-z]*)/g, (_, command: string, text: string) => {
      const n = (text.match(/-?\d*\.?\d+/g) ?? []).map(Number);
      if (command === 'M') {
        pen = { x: n[0], y: n[1] };
        return `M${show(pen)}`;
      }
      if (command === 'V') return n.map((y) => curve(pen, { x: pen.x, y }, { x: pen.x, y })).join('');
      let result = '';
      const size = command === 'C' ? 6 : 4;
      for (let i = 0; i + size <= n.length; i += size) {
        const points: Point[] = [];
        for (let j = i; j < i + size; j += 2) points.push({ x: n[j], y: n[j + 1] });
        const [one, two, three] = points;
        result += three
          ? curve(one, two, three)
          : curve(between(pen, one, 2 / 3), between(two, one, 2 / 3), two);
      }
      return result;
    });
  };

  return svg
    .replace(/ d="([^"]*)"/g, (_, path: string) => ` d="${fitPath(path)}"`)
    .replace(/cx="([^"]*)" cy="([^"]*)"/g, (_, x: string, y: string) => {
      const point = move({ x: Number(x), y: Number(y) });
      return `cx="${point.x.toFixed(1)}" cy="${point.y.toFixed(1)}"`;
    });
}
