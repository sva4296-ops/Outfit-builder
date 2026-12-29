const channels = (color: string) => [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
const brightness = ([r, g, b]: number[]) => 0.299 * r + 0.587 * g + 0.114 * b;

export const toHex = (rgb: number[]) =>
  `#${rgb.map((channel) => Math.round(Math.min(255, Math.max(0, channel))).toString(16).padStart(2, '0')).join('')}`.toUpperCase();

/**
 * Repaints a drawing whose main color is `main`. Seams and folds keep their distance in brightness
 * from the fabric: darker on light clothes, lighter on dark ones, so they always stay visible.
 */
export function recolor(svg: string, main: string, color: string) {
  const fabric = channels(color);
  const direction = brightness(fabric) < 70 ? 1 : -1;
  return svg.replace(/#[0-9a-f]{6}/gi, (old) => {
    const distance = Math.abs(brightness(channels(old)) - brightness(channels(main)));
    return toHex(fabric.map((channel) => channel + direction * distance));
  });
}
