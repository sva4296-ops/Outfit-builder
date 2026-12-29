import { ARM_CENTER, at, CENTER, clamp, LEG_INNER, mix, moveSvg, type Point, TORSO } from './body.ts';
import type { Category } from './outfit';

export type Cut = 'slim' | 'regular' | 'loose';
export const CUTS: Cut[] = ['slim', 'regular', 'loose'];

const UPPER: Category[] = ['top', 'hoodie', 'jacket', 'outerwear'];
const LOWER: Category[] = ['bottom', 'shorts'];

/** shortcut: dresses, skirts, shoes and hats come in one cut, add them when missed. */
export const hasCuts = (category: Category) => UPPER.includes(category) || LOWER.includes(category);

// Half the width of the drawn clothes for the upper body, below the arms.
const USUAL_HALF = 49;

const moveOut = ({ x, y }: Point, change: (out: number) => number): Point => ({
  x: CENTER + (x < CENTER ? -1 : 1) * change(Math.abs(x - CENTER)),
  y,
});

/** How much wider the middle of a garment gets at some height. The collar keeps its size. */
function widen(y: number, cut: Cut, half: number) {
  const full = cut === 'loose' ? 1.17 : Math.min(1, mix(1, (at(TORSO, y) + 4) / half, 0.6));
  return mix(1, full, clamp((y - 84) / 20, 0, 1));
}

function moveMiddle(point: Point, cut: Cut, half = USUAL_HALF): Point {
  const { x, y } = moveOut(point, (out) => out * widen(point.y, cut, half));
  return { x, y: cut === 'loose' ? y + Math.max(0, y - 136) * 0.07 : y };
}

function moveSleeve(point: Point, cut: Cut, half: number): Point {
  const wider = widen(point.y, cut, half);
  // The sleeve starts where the shoulder ends and comes back to the wrist.
  const down = clamp((point.y - 130) / 130, 0, 1);
  const center = at(ARM_CENTER, point.y) + half * (wider - 1) * (1 - down);
  const width = cut === 'loose' ? mix(1.25, 1.12, down) : mix(1, 0.86, clamp((point.y - 110) / 40, 0, 1));
  return moveOut(point, (out) =>
    mix(out * wider, center + (out - at(ARM_CENTER, point.y)) * width, clamp((point.y - 88) / 30, 0, 1)),
  );
}

/** The outer side of each leg moves, the inner one much less. */
function moveLeg(point: Point, cut: Cut): Point {
  const by = (cut === 'loose' ? 9 : -3) * clamp((point.y - 208) / 70, 0, 1);
  const inner = at(LEG_INNER, point.y);
  return moveOut(point, (out) => out + by * clamp((out - inner) / 24, -0.15, 1));
}

/** Moves a point on the front of a drawn garment, such as its logo, along with the cut. */
export function moveByCut(point: Point, category: Category, cut: Cut = 'regular') {
  return cut === 'regular' || !UPPER.includes(category) ? point : moveMiddle(point, cut);
}

/** The points of a path that are written in full, enough to know where it lies. */
function readPoints(element: string): Point[] {
  const path = element.match(/ d="([^"]*)"/)?.[1] ?? '';
  return [...path.matchAll(/[MCQ]([^A-Za-z]*)/g)].flatMap(([, text]) => {
    const n = (text.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    return n.flatMap((x, index) => (index % 2 === 0 ? [{ x, y: n[index + 1] }] : []));
  });
}

/** Draws a garment slimmer or looser than it was drawn. */
export function cutSvg(svg: string, category: Category, cut: Cut = 'regular') {
  if (cut === 'regular' || !hasCuts(category)) return svg;
  if (LOWER.includes(category)) return moveSvg(svg, (point) => moveLeg(point, cut));

  const outs = (points: Point[]) => points.map(({ x }) => Math.abs(x - CENTER));
  // Sleeves lie on one side and reach far out. The fronts of a coat do too, but they start near the middle.
  const isSleeve = (points: Point[]) =>
    (points.every(({ x }) => x < CENTER) || points.every(({ x }) => x > CENTER)) &&
    Math.max(...outs(points)) > 55 &&
    Math.min(...outs(points)) > 24;
  const elements = svg.match(/<[^>]*\/>/g) ?? [];
  const middles = elements.map(readPoints).filter((points) => points.length > 0 && !isSleeve(points));
  const widest = Math.max(0, ...middles.flatMap((points) => outs(points.filter(({ y }) => y > 150))));
  // A coat gets wider towards its hem, that says nothing about its shoulders.
  const half = clamp(widest, 40, USUAL_HALF);
  return elements
    .map((element) => {
      const points = readPoints(element);
      const move = points.length > 0 && isSleeve(points) ? moveSleeve : moveMiddle;
      return moveSvg(element, (point) => move(point, cut, half));
    })
    .join('');
}
