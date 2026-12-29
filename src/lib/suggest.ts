import { type Category, type Garment, type Outfit, type Season, sortBackToFront, type Style } from './outfit.ts';
import {
  FORMALITY,
  KEPT,
  NO_LAYER,
  PALETTES,
  RECENT,
  REPEATED,
  SUGGESTION_COUNT,
  USUAL_SEASONS,
  USUAL_STYLES,
  WEIGHTS,
} from './suggest-config.ts';

export type Palette = keyof typeof PALETTES;
/** `hue` is that of the accent, in degrees, when there is exactly one. */
export type Suggestion = { outfit: Outfit; score: number; palette: Palette; hue: number | null };
/** What no outfit can do without. */
type Missing = 'top' | 'bottom' | 'shoes';
type Wanted = { style: Style; season: Season; now: number };

const DAY = 24 * 60 * 60 * 1000;

function toHsl(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => Number.parseInt(hex.slice(start, start + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const l = max - range / 2;
  if (range === 0) return { h: 0, s: 0, l };
  const sector = max === r ? (g - b) / range : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return { h: (sector * 60 + 360) % 360, s: range / (1 - Math.abs(2 * l - 1)), l };
}

/** Black, white and grey, but also what is worn like them: beige, camel, brown, navy and denim. */
function isNeutral({ h, s, l }: ReturnType<typeof toHsl>) {
  const isEarth = h >= 15 && h <= 50 && s < 0.45;
  const isDenim = h >= 200 && h <= 235 && s < 0.45;
  return s < 0.15 || l < 0.13 || l > 0.92 || isEarth || isDenim;
}

type Piece = {
  garment: Garment;
  hue: number | null;
  lightness: number;
  formality: number;
  styleShare: number;
  penalty: number;
};

const fade = (at: number | null | undefined, now: number, { points, days }: { points: number; days: number }) =>
  at ? points * Math.min(1, Math.max(0, 1 - (now - at) / (days * DAY))) : 0;

function toPiece(garment: Garment, { style, now }: Wanted): Piece {
  const { styles, sketch, colors, lastWornAt, lastSuggestedAt } = garment;
  const color = sketch?.color ?? colors[0];
  // A garment whose color is not known is not held against the outfit.
  const hsl = toHsl(/^#[0-9a-f]{6}$/i.test(color ?? '') ? color : '#808080');
  const levels = styles.length > 0 ? styles.map((id) => FORMALITY[id]) : [FORMALITY[style]];
  return {
    garment,
    hue: isNeutral(hsl) ? null : hsl.h,
    lightness: hsl.l,
    formality: levels.reduce((sum, level) => sum + level, 0) / levels.length,
    styleShare: styles.length > 0 ? 1 : 0.6,
    penalty: fade(lastWornAt, now, RECENT.worn) + fade(lastSuggestedAt, now, RECENT.suggested),
  };
}

const spread = (values: number[]) => Math.max(...values) - Math.min(...values);

function readPalette(pieces: Piece[]): Pick<Suggestion, 'palette' | 'hue'> {
  const hues = pieces.flatMap(({ hue }) => (hue === null ? [] : [hue]));
  if (hues.length === 0) {
    return { palette: spread(pieces.map(({ lightness }) => lightness)) > 0.5 ? 'contrast' : 'neutral', hue: null };
  }
  if (hues.length === 1) return { palette: 'accent', hue: hues[0] };
  const distances = hues.flatMap((a, index) =>
    hues.slice(index + 1).map((b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b))),
  );
  const furthest = Math.max(...distances);
  if (furthest <= 15) return { palette: 'monochrome', hue: null };
  if (furthest <= 45) return { palette: 'analogous', hue: null };
  // Two families of color, opposite each other.
  const isOpposite = distances.every((distance) => distance <= 15 || distance >= 150);
  return { palette: isOpposite ? 'complementary' : 'mixed', hue: null };
}

type Combination = { pieces: Piece[]; score: number };

function rate(pieces: Piece[]): Combination {
  const patterned = pieces.filter(({ garment }) => garment.pattern !== 'plain').length;
  const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const score =
    WEIGHTS.color * PALETTES[readPalette(pieces).palette] +
    WEIGHTS.formality * Math.max(0, 1 - spread(pieces.map(({ formality }) => formality)) / 3) +
    WEIGHTS.pattern * (patterned <= 1 ? 1 : 0.4) +
    WEIGHTS.style * average(pieces.map(({ styleShare }) => styleShare)) -
    // The one worn last counts, so an outfit does not hide it behind fresh garments.
    Math.max(...pieces.map(({ penalty }) => penalty));
  return { pieces, score };
}

const isBold = ({ garment }: Piece) => garment.pattern === 'bold';

/** Every combination with one more garment, except those with two bold patterns. */
const extend = (combinations: Piece[][], options: Piece[]) =>
  combinations.flatMap((pieces) =>
    options
      .filter((option) => !isBold(option) || !pieces.some(isBold))
      .map((option) => rate([...pieces, option])),
  );

/** The best ones, without letting a single garment take all the places. */
function keepBest(combinations: Combination[]) {
  const uses = new Map<string, number>();
  const kept: Piece[][] = [];
  for (const { pieces } of combinations.sort((a, b) => b.score - a.score)) {
    if (kept.length === KEPT.combinations) break;
    if (pieces.some(({ garment }) => (uses.get(garment.id) ?? 0) >= KEPT.perGarment)) continue;
    for (const { garment } of pieces) uses.set(garment.id, (uses.get(garment.id) ?? 0) + 1);
    kept.push(pieces);
  }
  return kept;
}

const suits = <T>(chosen: T[], usual: T[] | undefined, wanted: T) =>
  chosen.length > 0 ? chosen.includes(wanted) : !usual || usual.includes(wanted);

/**
 * Up to five outfits, best first and different from each other, or the categories that are missing.
 * `now` is a time in milliseconds.
 */
export function suggestOutfits(items: Garment[], wanted: Wanted): { suggestions: Suggestion[]; missing: Missing[] } {
  const pieces = items
    .filter(
      ({ category, kind, styles, seasons }) =>
        suits(styles, USUAL_STYLES[kind ?? category] ?? USUAL_STYLES[category], wanted.style) &&
        suits(seasons, USUAL_SEASONS[kind ?? category] ?? USUAL_SEASONS[category], wanted.season),
    )
    .map((garment) => toPiece(garment, wanted));
  const of = (...categories: Category[]) => pieces.filter(({ garment }) => categories.includes(garment.category));

  const tops = of('top', 'hoodie');
  const bottoms = of('bottom', 'shorts', 'skirt');
  const dresses = of('dress');
  const shoes = of('shoes');
  const layers = of('jacket', 'outerwear');

  const missing: Missing[] = [];
  if (dresses.length === 0 && tops.length === 0) missing.push('top');
  if (dresses.length === 0 && bottoms.length === 0) missing.push('bottom');
  if (shoes.length === 0) missing.push('shoes');
  if (missing.length > 0) return { suggestions: [], missing };

  // Grown one garment at a time from the best so far, so 200 items never mean millions of outfits.
  const bases = keepBest([...extend(tops.map((top) => [top]), bottoms), ...dresses.map((dress) => rate([dress]))]);
  const dressed = keepBest(extend(bases, shoes));
  const finished = [
    ...dressed.map(rate).map(({ pieces: worn, score }) => ({ pieces: worn, score: score - NO_LAYER[wanted.season] })),
    ...extend(dressed, layers),
  ];

  const picked: Combination[] = [];
  const baseOf = ({ pieces: worn }: Combination) =>
    worn.flatMap(({ garment }) => (['shoes', 'jacket', 'outerwear'].includes(garment.category) ? [] : [garment.id])).join('+');
  const repeats = (one: Combination, other: Combination) =>
    one.pieces.filter((piece) => other.pieces.includes(piece)).length / one.pieces.length;
  let rest = finished;
  while (picked.length < SUGGESTION_COUNT && rest.length > 0) {
    const value = (one: Combination) => one.score - REPEATED * Math.max(0, ...picked.map((other) => repeats(one, other)));
    const best = rest.reduce(
      (leader, one) => {
        const points = value(one);
        return points > leader.points ? { one, points } : leader;
      },
      { one: rest[0], points: value(rest[0]) },
    ).one;
    picked.push(best);
    // The same clothes with other shoes or another coat are not a new idea.
    rest = rest.filter((one) => baseOf(one) !== baseOf(best));
  }

  return {
    missing,
    suggestions: picked.map(({ pieces: worn, score }) => ({
      outfit: sortBackToFront(worn.map(({ garment }) => garment)),
      score: Math.round(Math.min(100, Math.max(0, score))),
      ...readPalette(worn),
    })),
  };
}

/** The season a date falls in, in the northern hemisphere. */
export const seasonOf = (date: Date): Season =>
  (['winter', 'spring', 'summer', 'autumn'] as const)[Math.floor(((date.getMonth() + 1) % 12) / 3)];
