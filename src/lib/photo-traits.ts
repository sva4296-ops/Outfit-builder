import { Skia } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';

import { garmentColors } from '@/lib/color-cut';
import { guessCategory, hasLongSleeves } from '@/lib/drape';
import { readPixels } from '@/lib/image-pixels';
import type { Category } from '@/lib/outfit';
import { toHex } from '@/lib/recolor';

/** What a photo of a garment says about it. */
export type PhotoTraits = { colors: string[]; category: Category | null; isLongSleeved: boolean };

async function readTraits(uri: string): Promise<PhotoTraits | null> {
  const image = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  const pixels = image && readPixels(image, 160);
  if (!pixels) return null;
  const isInside = Uint8Array.from({ length: pixels.width * pixels.height }, (_, pixel) =>
    pixels.data[pixel * 4 + 3] > 127 ? 1 : 0,
  );
  const mask = { ...pixels, isInside };
  return { colors: garmentColors(pixels).map(toHex), category: guessCategory(mask), isLongSleeved: hasLongSleeves(mask) };
}

/** Undefined until the photo is read, null when it cannot be. */
export function usePhotoTraits(uri: string | undefined) {
  const [read, setRead] = useState<{ uri: string; traits: PhotoTraits | null }>();

  useEffect(() => {
    if (!uri) return;
    let isCurrent = true;
    readTraits(uri)
      .catch(() => null)
      .then((traits) => isCurrent && setRead({ uri, traits }));
    return () => {
      isCurrent = false;
    };
  }, [uri]);

  if (!uri) return null;
  return read?.uri === uri ? read.traits : undefined;
}
