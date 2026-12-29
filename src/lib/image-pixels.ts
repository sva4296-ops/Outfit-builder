import { AlphaType, ColorType, type SkImage, Skia } from '@shopify/react-native-skia';

import type { Pixels } from '@/lib/color-cut';

export const imageInfo = ({ width, height }: { width: number; height: number }) => ({
  width,
  height,
  colorType: ColorType.RGBA_8888,
  alphaType: AlphaType.Unpremul,
});

/** The image's RGBA pixels, shrunk until its long side is at most `maxSize`. */
export function readPixels(image: SkImage, maxSize: number): Pixels | null {
  const scale = Math.min(1, maxSize / Math.max(image.width(), image.height()));
  const width = Math.max(1, Math.round(image.width() * scale));
  const height = Math.max(1, Math.round(image.height() * scale));
  const surface = Skia.Surface.Make(width, height);
  if (!surface) return null;
  const all = Skia.XYWHRect(0, 0, image.width(), image.height());
  surface.getCanvas().drawImageRect(image, all, Skia.XYWHRect(0, 0, width, height), Skia.Paint());
  const data = surface.makeImageSnapshot().readPixels(0, 0, imageInfo({ width, height }));
  return data instanceof Uint8Array ? { data, width, height } : null;
}
