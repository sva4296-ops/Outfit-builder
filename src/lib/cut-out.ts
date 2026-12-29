import { type SkImage, Skia } from '@shopify/react-native-skia';
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';

import { type Box, cutOutByColor } from '@/lib/color-cut';
import { imageInfo, readPixels } from '@/lib/image-pixels';
import { type Cutout, cutOut } from '@/modules/garment-cutout';

// Enough for the avatar, and small enough to stay quick on a slow phone.
const MAX_SIZE = 640;

function savePng(image: SkImage) {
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

/** `errorCode` next to a cutout means the phone's model failed and cutting by color worked. */
export type CutResult = {
  cutout?: Cutout;
  /** The whole photo, upright. */
  original?: string;
  errorCode?: string;
};

/**
 * Cuts the garment out of a photo. The phone's model does it best, but in a busy photo it keeps
 * everything on the table; then it gets a second look at only the garment, found by its color.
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
    if (!photo || !found) return { cutout: whole, original: upright.uri };
    const { left, top, width, height } = found.cut.box;
    const { scale } = found;
    const part = crop(photo, { left: left * scale, top: top * scale, width: width * scale, height: height * scale });
    const cutout = part ? await cutOut(part, false).catch(() => whole) : whole;
    return { cutout, original: upright.uri };
  } catch (error) {
    const errorCode = (error as { code?: string }).code ?? 'ERR_UNKNOWN';
    const cut = findByColor()?.cut;
    const image = cut && Skia.Image.MakeImage(imageInfo(cut), Skia.Data.fromBytes(cut.data), cut.width * 4);
    if (!image) return { errorCode };
    // shortcut: no colors here, read them from the saved PNG when suggestions need them in milestone 5.
    const cutout = { uri: savePng(image), width: cut.width, height: cut.height, colors: [] };
    return { cutout, original: upright.uri, errorCode };
  }
}
