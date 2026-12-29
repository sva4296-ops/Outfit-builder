import { requireNativeModule } from 'expo';

export type Cutout = {
  /** PNG in the cache folder, at most 1024 px on its long side. Move it to keep it. */
  uri: string;
  width: number;
  height: number;
  /** Up to three dominant colors as #RRGGBB, most common first. Empty when the background was kept. */
  colors: string[];
};

/** Codes of the errors `cutOut` rejects with, next to unexpected ones. */
export const NO_SUBJECT = 'ERR_NO_SUBJECT';
export const MODEL_DOWNLOADING = 'ERR_MODEL_DOWNLOADING';

type GarmentCutoutModule = {
  cutOut(uri: string, keepBackground: boolean): Promise<Cutout>;
};

const native = requireNativeModule<GarmentCutoutModule>('GarmentCutout');

/**
 * Cuts the subject out of a photo, on the device. With `keepBackground` the photo is only
 * turned upright, downscaled and copied, for when the subject could not be found.
 */
export const cutOut: GarmentCutoutModule['cutOut'] = (uri, keepBackground) =>
  native.cutOut(uri, keepBackground);
