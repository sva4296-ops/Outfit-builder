import type { Category, Kind, Season, Style } from './outfit';

/** Points for each part of the score. Together they make 100. */
export const WEIGHTS = { color: 50, formality: 20, pattern: 10, style: 20 };

/** Share of the color points for each kind of palette. */
export const PALETTES = {
  accent: 1,
  contrast: 0.92,
  neutral: 0.82,
  monochrome: 0.9,
  analogous: 0.85,
  complementary: 0.8,
  mixed: 0.25,
};

/** Points lost by a garment that was just worn or suggested, fading to none over `days`. */
export const RECENT = { worn: { points: 25, days: 7 }, suggested: { points: 8, days: 3 } };

/** Points lost without a jacket or a coat. */
export const NO_LAYER: Record<Season, number> = { spring: 3, summer: 0, autumn: 6, winter: 14 };

/** Points lost by an outfit that repeats all of an earlier one, and proportionally less for a part. */
export const REPEATED = 40;

/** 1 to 5, from relaxed to dressed up. */
export const FORMALITY: Record<Style, number> = { sport: 1, casual: 2, 'smart-casual': 3, elegant: 5 };

/** What a garment suits while the user has not said: its kind counts first, then its category, the rest suits everything. */
export const USUAL_STYLES: Partial<Record<Category | Kind, Style[]>> = {
  joggers: ['casual', 'sport'],
  blazer: ['smart-casual', 'elegant'],
  hoodie: ['casual', 'sport'],
  shorts: ['casual', 'sport'],
};
export const USUAL_SEASONS: Partial<Record<Category | Kind, Season[]>> = {
  puffer: ['winter'],
  blazer: ['spring', 'autumn', 'winter'],
  turtleneck: ['autumn', 'winter'],
  hoodie: ['spring', 'autumn', 'winter'],
  shorts: ['summer'],
  jacket: ['spring', 'autumn'],
  outerwear: ['autumn', 'winter'],
};

export const SUGGESTION_COUNT = 5;
/** Combinations kept after each step, and how many of them may share a garment. */
export const KEPT = { combinations: 80, perGarment: 8 };
