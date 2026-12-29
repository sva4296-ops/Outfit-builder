import { BlendMode, FilterMode, MipmapMode, type SkImage, Skia } from '@shopify/react-native-skia';
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { type Box, type ColorCut, cutOutByColor } from '@/lib/color-cut';
import { imageInfo, readPixels } from '@/lib/image-pixels';
import { type Cutout, cutOut } from '@/modules/garment-cutout';

// Enough to find the outline, and small enough to stay quick on a slow phone.
const MAX_SIZE = 640;

export function savePng(image: SkImage) {
  const file = new File(Paths.cache, `${randomUUID()}.png`);
  file.writeSync(image.encodeToBytes());
  return file.uri;
}

/** Saves the part of the photo inside `box`, with a little room around it. */
function crop(photo: SkImage, box: Box) {
  const margin = 0.04 * Math.max(box.width, box.height);
  const left = Math.max(0, box.left - margin);
  const top = Math.max(0, box.top - margin);
  const width = Math.min(photo.width(), box.left + box.width + margin) - left;
  const height = Math.min(photo.height(), box.top + box.height + margin) - top;
  const surface = Skia.Surface.Make(Math.round(width), Math.round(height));
  if (!surface) return null;
  surface.getCanvas().drawImage(photo, -left, -top);
  return savePng(surface.makeImageSnapshot());
}

/** Cuts the found outline out of the whole photo, which has more detail than the pixels it was found in. */
function cutByOutline(photo: SkImage, cut: ColorCut, scale: number): Cutout | null {
  const mask = Skia.Image.MakeImage(imageInfo(cut), Skia.Data.fromBytes(cut.data), cut.width * 4);
  const width = Math.round(cut.width * scale);
  const height = Math.round(cut.height * scale);
  const surface = Skia.Surface.Make(width, height);
  if (!mask || !surface) return null;
  const canvas = surface.getCanvas();
  canvas.drawImage(photo, -cut.box.left * scale, -cut.box.top * scale);
  const paint = Skia.Paint();
  paint.setBlendMode(BlendMode.DstIn);
  const all = Skia.XYWHRect(0, 0, cut.width, cut.height);
  canvas.drawImageRectOptions(mask, all, Skia.XYWHRect(0, 0, width, height), FilterMode.Linear, MipmapMode.None, paint);
  // shortcut: no colors here, the form reads them from the cutout. Read them too when something else needs them.
  return { uri: savePng(surface.makeImageSnapshot()), width, height, colors: [] };
}

// The picker and the native module leave their copies in these folders, never the user's own photo.
const IS_TEMPORARY = /^file:.*\/(tmp|cache|Caches)\//;

/** Deletes a temporary file, such as a photo that was already read. */
export function discard(uri: string | undefined) {
  if (!uri || !IS_TEMPORARY.test(uri)) return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone, or the system empties the cache later.
  }
}

/** `errorCode` next to a cutout means the phone's model failed and cutting by color worked. */
export type CutResult = {
  cutout?: Cutout;
  errorCode?: string;
};

/**
 * Cuts the garment out of a photo. The phone's model does it best, but in a busy photo it keeps
 * everything on the table; then it gets a second look at only the garment, found by its color.
 * The cutout is only read, for the drawing. No other copy of the photo is left behind.
 */
export async function cutOutGarment(uri: string): Promise<CutResult> {
  const upright = await cutOut(uri, true);
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(upright.uri));
  const findByColor = () => {
    const pixels = photo && readPixels(photo, MAX_SIZE);
    const cut = pixels && cutOutByColor(pixels);
    return cut ? { cut, scale: upright.width / pixels.width } : null;
  };

  try {
    const whole = await cutOut(upright.uri, false);
    const isMostOfThePhoto = whole.width * whole.height > upright.width * upright.height * 0.7;
    const found = isMostOfThePhoto ? findByColor() : null;
    if (!photo || !found) return { cutout: whole };
    const { left, top, width, height } = found.cut.box;
    const { scale } = found;
    const part = crop(photo, { left: left * scale, top: top * scale, width: width * scale, height: height * scale });
    const cutout = part ? await cutOut(part, false).catch(() => whole) : whole;
    discard(part ?? undefined);
    if (cutout !== whole) discard(whole.uri);
    return { cutout };
  } catch (error) {
    const errorCode = (error as { code?: string }).code ?? 'ERR_UNKNOWN';
    const found = findByColor();
    const cutout = photo && found && cutByOutline(photo, found.cut, found.scale);
    return cutout ? { cutout, errorCode } : { errorCode };
  } finally {
    discard(upright.uri);
  }
}
