import { cutSvg } from '@/lib/cut';
import type { Category, Drawing, Garment, Kind, Photo } from '@/lib/outfit';
import { recolor } from '@/lib/recolor';

import { SAMPLE_GARMENTS, type SampleId } from './sample-garments';

type Shape = { id: Kind; sample: SampleId; main: string };

// The kinds of each category. Every one is a drawn sample, repainted, and the first is the usual guess.
// shortcut: few shapes, draw more when people miss them.
export const SHAPES: Record<Category, Shape[]> = {
  top: [
    { id: 'tee', sample: 'black-tee', main: '#141414' },
    { id: 'sweater', sample: 'burgundy-sweater', main: '#7A2E2B' },
    { id: 'shirt', sample: 'oxford-shirt', main: '#FFFFFF' },
    { id: 'polo', sample: 'green-polo', main: '#2F5D4A' },
    { id: 'turtleneck', sample: 'cream-turtleneck', main: '#E3DAC6' },
    { id: 'tank', sample: 'white-tank', main: '#FFFFFF' },
  ],
  hoodie: [
    { id: 'hoodie', sample: 'grey-hoodie', main: '#A9A9A6' },
    { id: 'zip-hoodie', sample: 'navy-zip-hoodie', main: '#2E3A50' },
    { id: 'sweatshirt', sample: 'beige-sweatshirt', main: '#C9B79A' },
    { id: 'zip-sweatshirt', sample: 'black-zip-sweatshirt', main: '#232325' },
  ],
  bottom: [
    { id: 'jeans', sample: 'navy-jeans', main: '#27374F' },
    { id: 'trousers', sample: 'camel-trousers', main: '#B59A6E' },
    { id: 'wide-trousers', sample: 'black-trousers', main: '#1B1B1A' },
    { id: 'joggers', sample: 'grey-joggers', main: '#A3A3A1' },
  ],
  shorts: [
    { id: 'denim-shorts', sample: 'denim-shorts', main: '#6F8FB3' },
    { id: 'sport-shorts', sample: 'black-shorts', main: '#1D1D1F' },
  ],
  skirt: [
    { id: 'skirt', sample: 'black-skirt', main: '#1A1A1A' },
    { id: 'midi-skirt', sample: 'beige-midi-skirt', main: '#CDB99A' },
  ],
  dress: [
    { id: 'dress', sample: 'black-dress', main: '#171716' },
    { id: 'long-dress', sample: 'green-dress', main: '#4F5B45' },
  ],
  jacket: [
    { id: 'bomber', sample: 'black-bomber', main: '#29292B' },
    { id: 'zip-jacket', sample: 'navy-jacket', main: '#2C3A4F' },
    { id: 'denim-jacket', sample: 'denim-jacket', main: '#5F7FA3' },
    { id: 'puffer', sample: 'olive-puffer', main: '#5C6147' },
    { id: 'blazer', sample: 'navy-blazer', main: '#2B3548' },
  ],
  outerwear: [
    { id: 'coat', sample: 'camel-coat', main: '#B98F5E' },
    { id: 'long-coat', sample: 'grey-coat', main: '#8E8E8B' },
  ],
  shoes: [
    { id: 'sneakers', sample: 'white-sneakers', main: '#FFFFFF' },
    { id: 'boots', sample: 'brown-boots', main: '#5B3A26' },
    { id: 'shoes', sample: 'black-shoes', main: '#1B1B1A' },
  ],
  hat: [
    { id: 'cap', sample: 'navy-cap', main: '#27374F' },
    { id: 'beanie', sample: 'burgundy-beanie', main: '#7A2E2B' },
  ],
};

/** What stands for the garment on screen: its sketch when it has one, otherwise its own image. */
export function shownImage({
  category,
  kind,
  sketch,
  image,
}: Pick<Garment, 'category' | 'kind' | 'sketch' | 'image'>): Drawing | Photo {
  const shape = sketch && SHAPES[category].find(({ id }) => id === kind);
  const drawing = shape && SAMPLE_GARMENTS.find(({ id }) => id === shape.sample)?.image;
  if (!drawing || 'path' in drawing) return image;
  const paint = (svg: string) => cutSvg(recolor(svg, shape.main, sketch.color), category, sketch.cut);
  const [x, y, width, height] = drawing.viewBox.split(' ').map(Number);
  // A loose garment is wider and longer than the drawing it comes from.
  const viewBox = sketch.cut === 'loose' ? `${x - 10} ${y} ${width + 20} ${height + 14}` : drawing.viewBox;
  return { viewBox, svg: paint(drawing.svg), lining: drawing.lining && paint(drawing.lining) };
}
