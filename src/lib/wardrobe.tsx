import { randomUUID } from 'expo-crypto';
import { openDatabaseSync } from 'expo-sqlite';
import type { TFunction } from 'i18next';
import { createContext, type ReactNode, use, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState } from 'react-native';

import { SAMPLE_GARMENTS } from '@/data/sample-garments';
import { SAMPLE_SAVED_OUTFITS } from '@/data/sample-outfits';
import type { Profile } from '@/lib/body';
import { createSync, type SyncStatus } from '@/lib/cloud';
import {
  deleteEverything,
  deleteItem,
  deleteOutfit,
  insertItem,
  markSuggested,
  markWorn,
  migrate,
  readWardrobe,
  renameOutfit,
  saveOutfit,
  saveProfile,
  setAvatarOutfit,
  type StoredGarment,
  updateItem,
} from '@/lib/database';
import {
  categoriesFor,
  type Category,
  type Drawing,
  type Garment,
  type GarmentDetails,
  type Outfit,
  sortBackToFront,
  toggleGarment,
} from '@/lib/outfit';
import { discard, savePng } from '@/lib/cut-out';
import { deletePhoto, storePhoto } from '@/lib/photo-files';
import type { LogoImage } from '@/lib/photo-logo';
import { en } from '@/locales/en';
import { ro } from '@/locales/ro';

type Wardrobe = {
  /** Null until the user has set up the mannequin. */
  profile: Profile | null;
  /** Clothes the mannequin is not offered are left out here and below, and stay stored. */
  garments: Garment[];
  outfit: Outfit;
  /** `name` is empty until the user gives one. */
  saved: { outfit: Outfit; name: string }[];
  syncStatus: SyncStatus;
  /** Also runs by itself, when the app opens and after every change. */
  sync: () => void;
  /** Adds the drawn samples that are missing, of one category or of all with a few outfits. */
  loadSamples: (categories?: Category[]) => void;
  // These return whether the change was stored.
  setProfile: (profile: Profile) => boolean;
  /** Keeps the drawing and the logo, never the photo they come from. */
  add: (details: GarmentDetails, colors: string[], logo: LogoImage | null) => boolean;
  update: (id: string, details: GarmentDetails) => boolean;
  remove: (garment: Garment) => boolean;
  wear: (outfit: Outfit) => void;
  wearToday: (outfit: Outfit) => void;
  save: (outfit: Outfit, name: string) => boolean;
  rename: (outfit: Outfit, name: string) => boolean;
  unsave: (outfit: Outfit) => boolean;
  /** Notes what was shown, without re-rendering: the list on screen must not reorder itself. */
  noteSuggested: (outfit: Outfit) => void;
  clear: () => void;
};

// Clothes without a logo have no file, their sketch draws them.
const NO_IMAGE: Drawing = { viewBox: '0 0 240 560', svg: '' };

const WardrobeContext = createContext<Wardrobe | null>(null);

// Each account gets its own file, so two people sharing a phone never see each other's clothes.
function openWardrobe(userId: string) {
  const db = openDatabaseSync(`wardrobe-${userId}.db`);
  migrate(db);
  return db;
}

/** `t` is passed in, so that the result is computed again when the language changes. */
function withImage(stored: StoredGarment, t: TFunction): Garment[] {
  if (stored.image) return [{ ...stored, image: stored.image }];
  const sample = SAMPLE_GARMENTS.find(({ id }) => id === stored.id);
  if (!sample) return stored.sketch ? [{ ...stored, image: NO_IMAGE }] : [];
  // Samples stored by earlier versions have no kind, styles, seasons and colors yet.
  const styles = stored.styles.length > 0 ? stored.styles : sample.styles;
  const seasons = stored.seasons.length > 0 ? stored.seasons : sample.seasons;
  // A sample follows the language until the user renames it.
  const isRenamed = stored.label !== ro.samples[sample.id] && stored.label !== en.samples[sample.id];
  const label = isRenamed ? stored.label : t(`samples.${sample.id}`);
  const kind = stored.kind ?? sample.kind;
  return [{ ...stored, label, kind, image: sample.image, colors: sample.colors, styles, seasons }];
}

/** `userId` is read once: give the provider a `key` that changes with it. */
export function WardrobeProvider({ userId, children }: { userId: string; children: ReactNode }) {
  const { t } = useTranslation();
  const [db] = useState(() => openWardrobe(userId));
  const [stored, setStored] = useState(() => readWardrobe(db));

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('syncing');

  const refresh = () => {
    const next = readWardrobe(db);
    setStored((previous) => {
      // The same object while nothing changed, so clothes are not fitted to the body again.
      const isSameBody = JSON.stringify(next.profile) === JSON.stringify(previous.profile);
      return isSameBody ? { ...next, profile: previous.profile } : next;
    });
  };
  const [cloudSync] = useState(() => createSync(db, userId, { onPulled: refresh, onStatus: setSyncStatus }));

  useEffect(() => {
    cloudSync.run();
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') cloudSync.run();
    });
    return () => {
      listener.remove();
      cloudSync.stop();
    };
  }, [cloudSync]);

  // The screens always show what the database holds, so a failed write cannot look saved.
  const change = (write: () => void) => {
    try {
      db.withTransactionSync(write);
      refresh();
      cloudSync.runSoon();
      return true;
    } catch {
      Alert.alert(t('errors.notSaved'), t('errors.notSavedHint'));
      return false;
    }
  };

  const allGarments = stored.garments.flatMap((garment) => withImage(garment, t));
  const offered = categoriesFor(stored.profile?.sex);
  const garments = allGarments.filter(({ category }) => offered.includes(category));
  const byId = new Map(garments.map((garment) => [garment.id, garment]));
  const toOutfit = (ids: string[]) => sortBackToFront(ids.flatMap((id) => byId.get(id) ?? []));

  const wardrobe: Wardrobe = {
    profile: stored.profile,
    garments,
    // Put on one by one, so clothes worn together before a rule existed follow it too.
    outfit: toOutfit(stored.wornIds).reduce<Outfit>((worn, garment) => toggleGarment(worn, garment), []),
    syncStatus,
    sync: cloudSync.run,
    saved: stored.saved
      .filter(({ ids }) => ids.every((id) => byId.has(id)))
      .map(({ ids, name }) => ({ outfit: toOutfit(ids), name })),
    loadSamples: (categories) =>
      change(() => {
        const now = Date.now();
        const missing = SAMPLE_GARMENTS.filter(({ id }) => !allGarments.some((garment) => garment.id === id));
        missing
          .filter((garment) => !categories || categories.includes(garment.category))
          .forEach((garment) => insertItem(db, { ...garment, label: t(`samples.${garment.id}`) }, now));
        if (categories) return;
        SAMPLE_SAVED_OUTFITS.forEach((outfit) => saveOutfit(db, outfit, now));
        setAvatarOutfit(db, SAMPLE_SAVED_OUTFITS[0]);
      }),
    setProfile: (profile) => change(() => saveProfile(db, profile)),
    add: ({ sketch, ...details }, colors, logo) =>
      change(() => {
        const garment = { ...details, id: randomUUID(), colors };
        if (!sketch || !logo) return insertItem(db, { ...garment, sketch, image: NO_IMAGE }, Date.now());
        const uri = savePng(logo.image);
        const image = { path: storePhoto(uri, garment.id), width: logo.image.width(), height: logo.image.height() };
        discard(uri);
        insertItem(db, { ...garment, sketch: { ...sketch, logo: logo.box }, image }, Date.now());
      }),
    update: (id, details) => change(() => updateItem(db, id, details)),
    remove: ({ id, image }) => {
      const isRemoved = change(() => deleteItem(db, id));
      if (isRemoved && 'path' in image) deletePhoto(image.path);
      return isRemoved;
    },
    wear: (outfit) => change(() => setAvatarOutfit(db, outfit)),
    wearToday: (outfit) =>
      change(() => {
        setAvatarOutfit(db, outfit);
        markWorn(db, outfit, Date.now());
      }),
    save: (outfit, name) => change(() => saveOutfit(db, outfit, Date.now(), name)),
    rename: (outfit, name) => change(() => renameOutfit(db, outfit, name)),
    unsave: (outfit) => change(() => deleteOutfit(db, outfit)),
    noteSuggested: (outfit) => {
      try {
        db.withTransactionSync(() => markSuggested(db, outfit, Date.now()));
      } catch {
        // Only makes the next suggestions a little less varied.
      }
    },
    clear: () => {
      if (!change(() => deleteEverything(db))) return;
      for (const { image } of allGarments) if ('path' in image) deletePhoto(image.path);
    },
  };

  return <WardrobeContext value={wardrobe}>{children}</WardrobeContext>;
}

export function useWardrobe() {
  const wardrobe = use(WardrobeContext);
  if (!wardrobe) throw new Error('useWardrobe needs a WardrobeProvider above it');
  return wardrobe;
}
