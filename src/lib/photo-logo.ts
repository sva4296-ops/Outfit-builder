import { type SkImage, Skia } from '@shopify/react-native-skia';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useState } from 'react';

import type { Box } from '@/lib/color-cut';
import { imageInfo, readPixels } from '@/lib/image-pixels';
import { canHaveLogo, findLogo } from '@/lib/logo';
import type { Category, Garment } from '@/lib/outfit';
import { photoUri } from '@/lib/photo-files';

/** `box` is on the drawn mannequin. */
export type LogoImage = { image: SkImage; box: Box };

// Small logos need more detail than the rest of the avatar.
const PHOTO_SIZE = 1024;

async function loadLogo(uri: string, category: Category, box?: Box): Promise<LogoImage | null> {
  const photo = Skia.Image.MakeImageFromEncoded(await Skia.Data.fromURI(uri));
  if (box) return photo && { image: photo, box };
  const pixels = photo && readPixels(photo, PHOTO_SIZE);
  const logo = pixels && findLogo(pixels, category);
  if (!logo) return null;
  const { data, width } = logo.pixels;
  const image = Skia.Image.MakeImage(imageInfo(logo.pixels), Skia.Data.fromBytes(data), width * 4);
  return image && { image, box: logo.box };
}

let lastSearch: Promise<unknown> = Promise.resolve();

/**
 * The logo of clothes that still have their photo. Looking for it takes long and blocks the app, so it is
 * done once, one garment at a time, and remembered on the phone.
 * shortcut: kept after the garment is deleted, a few KB each. Raise the version when `findLogo` changes.
 */
async function recallLogo(path: string, category: Category): Promise<LogoImage | null> {
  const key = `logo-1/${category}/${path}`;
  const known = await Storage.getItem(key);
  if (known) {
    const saved = JSON.parse(known) as { png: string; box: Box } | { png: null };
    if (!saved.png) return null;
    const image = Skia.Image.MakeImageFromEncoded(Skia.Data.fromBase64(saved.png));
    if (image) return { image, box: saved.box };
  }
  const search = lastSearch.then(async () => {
    // Lets the app answer touches between two garments.
    await new Promise((resolve) => setTimeout(resolve, 100));
    const logo = await loadLogo(photoUri(path), category);
    await Storage.setItem(key, JSON.stringify(logo ? { png: logo.image.encodeToBase64(), box: logo.box } : { png: null }));
    return logo;
  });
  lastSearch = search.catch(() => null);
  return search;
}

// A saved photo never changes, so its logo is looked for once.
const logos = new Map<string, Promise<LogoImage | null>>();

/** The garment's logo, saved or found in its photo. Undefined while it is looked for, null when there is none. */
export function useLogo({ category, sketch, image }: Partial<Pick<Garment, 'category' | 'sketch' | 'image'>>) {
  const [found, setFound] = useState<{ key: string; logo: LogoImage | null }>();
  const path = image && 'path' in image ? image.path : undefined;
  const box = sketch?.logo;
  const isPossible = path !== undefined && category !== undefined && canHaveLogo(category);
  const key = `${category}/${path}`;

  useEffect(() => {
    if (!isPossible) return;
    let isCurrent = true;
    // A photo that is just being added has a full uri.
    const load = () => (box || path.includes('://') ? loadLogo(photoUri(path), category, box) : recallLogo(path, category));
    const loading = logos.get(key) ?? load().catch(() => null);
    logos.set(key, loading);
    loading.then((logo) => isCurrent && setFound({ key, logo }));
    return () => {
      isCurrent = false;
    };
  }, [isPossible, path, category, box, key]);

  if (!isPossible) return null;
  return found?.key === key ? found.logo : undefined;
}
