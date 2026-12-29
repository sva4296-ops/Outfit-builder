import { Directory, File, Paths } from 'expo-file-system';

const FOLDER = 'clothes';

/** Takes a relative path, or the uri of a photo that is not stored yet. */
export const photoUri = (path: string) => (path.includes('://') ? path : new File(Paths.document, path).uri);

/** Copies a cutout out of the cache, where the system may delete it, and returns its relative path. */
export function storePhoto(uri: string, id: string) {
  new Directory(Paths.document, FOLDER).create({ intermediates: true, idempotent: true });
  const path = `${FOLDER}/${id}.png`;
  new File(uri).copySync(new File(Paths.document, path));
  return path;
}

/** Where the whole photo is kept, next to the cutout that the colors and the logo are read from. */
export const originalPath = (path: string) => path.replace(/\.png$/, '-original.png');

export const hasPhoto = (path: string) => new File(Paths.document, path).exists;

export const readPhoto = (path: string) => new File(Paths.document, path).arrayBuffer();

export function deletePhoto(path: string) {
  for (const file of [path, originalPath(path)]) {
    try {
      new File(Paths.document, file).delete();
    } catch {
      // The garment is already gone from the database, a leftover file only takes some space.
    }
  }
}
