import { type SkImage, Skia } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';

import type { Box } from '@/lib/color-cut';
import { imageInfo, readPixels } from '@/lib/image-pixels';
import { findLogo } from '@/lib/logo';
import type { Category } from '@/lib/outfit';

/** `box` is on the drawn mannequin. */
export type LogoImage = { image: SkImage; box: Box };

// Small logos need more detail than the rest of the avatar.
const PHOTO_SIZE = 1024;

async function loadLogo(uri: string, category: Category): Promise<LogoImage | null> {
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  const pixels = photo && readPixels(photo, PHOTO_SIZE);
  const logo = pixels && findLogo(pixels, category);
  if (!logo) return null;
  const { data, width } = logo.pixels;
  const image = Skia.Image.MakeImage(imageInfo(logo.pixels), Skia.Data.fromBytes(data), width * 4);
  return image && { image, box: logo.box };
}

// A saved photo never changes, so its logo is looked for once.
const logos = new Map<string, Promise<LogoImage | null>>();

/** The logo on a garment's photo. Null until it is found, and when there is none. */
export function useLogo(uri: string | undefined, category: Category | undefined) {
  const [found, setFound] = useState<{ key: string; logo: LogoImage | null }>();
  const key = `${category}/${uri}`;

  useEffect(() => {
    if (!uri || !category) return;
    let isCurrent = true;
    const loading = logos.get(key) ?? loadLogo(uri, category).catch(() => null);
    logos.set(key, loading);
    loading.then((logo) => isCurrent && setFound({ key, logo }));
    return () => {
      isCurrent = false;
    };
  }, [uri, category, key]);

  return found?.key === key ? found.logo : null;
}
