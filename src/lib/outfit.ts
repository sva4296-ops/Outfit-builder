import type { ro } from '@/locales/ro';

import type { Sex } from './body';
import type { Box } from './color-cut';
import type { Cut } from './cut';

export type Category =
  | 'top'
  | 'hoodie'
  | 'bottom'
  | 'shorts'
  | 'skirt'
  | 'dress'
  | 'jacket'
  | 'outerwear'
  | 'shoes'
  | 'hat';

export type Style = 'casual' | 'smart-casual' | 'elegant' | 'sport';
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export type Pattern = 'plain' | 'subtle' | 'bold';

export type Drawing = {
  viewBox: string;
  svg: string;
  /** Inside of an open coat: shown when the coat lies flat, hidden once a body fills it. */
  lining?: string;
};

/** `path` is relative to the documents folder, whose absolute location changes between app updates. */
export type Photo = { path: string; width: number; height: number };

/** Finer than a category, such as a hoodie with a zip. SHAPES lists the kinds of each category. */
export type Kind = keyof typeof ro.kinds;

/** The drawing of the garment's kind in this color, which is all that is kept of a photo. */
export type Sketch = {
  color: string;
  /**
   * Where the logo sits on the drawn mannequin, the garment's image is then only the logo.
   * Absent without one, and on clothes from before, whose image is still the cut out photo.
   */
  logo?: Box;
  /** Leaves out the logo found in the photo. */
  isLogoHidden?: boolean;
  /** Regular when absent. */
  cut?: Cut;
};

/** What the user fills in about a garment. */
export type GarmentDetails = {
  label: string;
  category: Category;
  /** Null when it was never chosen. */
  kind: Kind | null;
  styles: Style[];
  seasons: Season[];
  pattern: Pattern;
  /** Null shows the garment's own image. */
  sketch: Sketch | null;
};

export type Garment = GarmentDetails & {
  id: string;
  colors: string[];
  image: Drawing | Photo;
  /** Times in milliseconds, null or absent when it never happened. */
  lastWornAt?: number | null;
  lastSuggestedAt?: number | null;
};

export type Outfit = Garment[];

export const CATEGORIES: Category[] = [
  'top',
  'hoodie',
  'bottom',
  'shorts',
  'skirt',
  'dress',
  'jacket',
  'outerwear',
  'shoes',
  'hat',
];

/** Where clothes go on the body, from head to feet, and the groups to choose from there. */
export const SLOTS = {
  head: [['hat']],
  body: [['top', 'hoodie'], ['dress'], ['jacket'], ['outerwear']],
  legs: [['bottom'], ['shorts'], ['skirt']],
  feet: [['shoes']],
} satisfies Record<string, Category[][]>;
export type Slot = keyof typeof SLOTS;

const NOT_FOR_MALE: Category[] = ['skirt', 'dress'];

/** The categories to offer for a mannequin. All of them while there is none yet. */
export const categoriesFor = (sex: Sex | undefined) =>
  CATEGORIES.filter((category) => sex !== 'male' || !NOT_FOR_MALE.includes(category));

export const STYLES: Style[] = ['casual', 'smart-casual', 'elegant', 'sport'];
export const SEASONS: Season[] = ['spring', 'summer', 'autumn', 'winter'];
export const PATTERNS: Pattern[] = ['plain', 'subtle', 'bold'];

// Where a photo of each category lands on the 240 x 560 body, before the user adjusts it.
const BODY_BOXES: Record<Category, { top: number; width: number; height: number }> = {
  top: { top: 78, width: 164, height: 200 },
  hoodie: { top: 74, width: 168, height: 206 },
  bottom: { top: 202, width: 100, height: 326 },
  shorts: { top: 202, width: 100, height: 134 },
  skirt: { top: 202, width: 104, height: 230 },
  dress: { top: 82, width: 132, height: 350 },
  jacket: { top: 74, width: 174, height: 206 },
  outerwear: { top: 72, width: 178, height: 340 },
  shoes: { top: 500, width: 84, height: 60 },
  hat: { top: 0, width: 56, height: 34 },
};

/** Fits a photo inside its category's box: centered sideways, hanging from the top. */
export function placeOnBody(category: Category, photo: { width: number; height: number }) {
  const box = BODY_BOXES[category];
  const scale = Math.min(box.width / photo.width, box.height / photo.height);
  const width = photo.width * scale;
  return { x: 120 - width / 2, y: box.top, width, height: photo.height * scale };
}

const BACK_TO_FRONT: Category[] = [
  'shoes',
  'bottom',
  'shorts',
  'skirt',
  'top',
  'dress',
  'hoodie',
  'jacket',
  'outerwear',
  'hat',
];

const REPLACES: Record<Category, Category[]> = {
  // One at a time: a shirt shows around the edges of a sweatshirt worn over it.
  top: ['top', 'hoodie', 'dress'],
  hoodie: ['top', 'hoodie'],
  bottom: ['bottom', 'shorts', 'skirt', 'dress'],
  shorts: ['bottom', 'shorts', 'skirt', 'dress'],
  skirt: ['bottom', 'shorts', 'skirt', 'dress'],
  dress: ['dress', 'top', 'bottom', 'shorts', 'skirt'],
  jacket: ['jacket', 'outerwear'],
  outerwear: ['jacket', 'outerwear'],
  shoes: ['shoes'],
  hat: ['hat'],
};

export const sortBackToFront = (outfit: Outfit): Outfit =>
  [...outfit].sort((a, b) => BACK_TO_FRONT.indexOf(a.category) - BACK_TO_FRONT.indexOf(b.category));

/** Puts a garment on, or takes it off if worn. The result is always sorted back to front. */
export function toggleGarment(outfit: Outfit, garment: Garment): Outfit {
  if (outfit.some(({ id }) => id === garment.id)) {
    return outfit.filter(({ id }) => id !== garment.id);
  }
  const kept = outfit.filter(({ category }) => !REPLACES[garment.category].includes(category));
  return sortBackToFront([...kept, garment]);
}

export const outfitKey = (outfit: Outfit) => outfit.map(({ id }) => id).join('+');

export const outfitLabel = (outfit: Outfit) => outfit.map(({ label }) => label).join(', ');
