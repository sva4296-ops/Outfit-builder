import type { SQLiteDatabase } from 'expo-sqlite';

import { deleteItem } from './database.ts';
import { CATEGORIES } from './outfit.ts';

// What travels to the account. What the mannequin wears right now stays on each phone.
const COLUMNS = {
  items: [
    'label', 'category', 'kind', 'image_path', 'image_width', 'image_height', 'colors',
    'pattern', 'styles', 'seasons', 'sketch', 'last_worn_at', 'created_at',
  ],
  outfits: ['name', 'created_at'],
  profile: ['sex', 'height_cm', 'weight_kg', 'silhouette', 'skin_tone'],
};

type Value = string | number | null;

/** A row of the `records` table. `data` is null once the thing is deleted. */
export type CloudRecord = {
  kind: keyof typeof COLUMNS;
  id: string;
  data: Record<string, Value> | null;
  changed_at: number;
};

/** The account's side of the sync, and the photo files on the phone. */
export type Cloud = {
  readRecords: () => Promise<CloudRecord[]>;
  writeRecords: (records: CloudRecord[]) => Promise<void>;
  uploadPhoto: (id: string, path: string) => Promise<void>;
  /** Does nothing when the phone already has the photo. */
  downloadPhoto: (id: string, path: string) => Promise<void>;
  deleteCloudPhotos: (ids: string[]) => Promise<void>;
  deleteLocalPhoto: (path: string) => void;
};

function isNews(db: SQLiteDatabase, { kind, id, changed_at }: CloudRecord) {
  const local = db.getFirstSync<{ changed_at: number }>('SELECT changed_at FROM changes WHERE kind = ? AND id = ?', kind, id);
  return !local || local.changed_at < changed_at;
}

/** The id of a saved outfit is made of the ids of its items. */
const hasItems = (db: SQLiteDatabase, outfitId: string) =>
  outfitId.split('+').every((id) => db.getFirstSync('SELECT 1 FROM items WHERE id = ?', id));

function store(db: SQLiteDatabase, { kind, id, data, changed_at }: CloudRecord) {
  if (!data) {
    if (kind === 'items') deleteItem(db, id);
    else db.runSync(`DELETE FROM ${kind} WHERE id = ?`, id);
  } else {
    // Another version of the app may know fewer columns.
    const columns = COLUMNS[kind].filter((column) => column in data);
    db.runSync(
      `INSERT INTO ${kind} (id, ${columns.join(', ')}) VALUES (?${', ?'.repeat(columns.length)})
       ON CONFLICT (id) DO UPDATE SET ${columns.map((column) => `${column} = excluded.${column}`).join(', ')}`,
      id,
      ...columns.map((column) => data[column]),
    );
    if (kind === 'items') db.runSync('UPDATE items SET is_photo_uploaded = 1 WHERE id = ?', id);
    if (kind === 'outfits') {
      for (const itemId of id.split('+')) {
        db.runSync('INSERT OR IGNORE INTO outfit_items (outfit_id, item_id) VALUES (?, ?)', id, itemId);
      }
    }
  }
  // Replaces what the triggers just noted: this change is not the phone's own.
  db.runSync('INSERT OR REPLACE INTO changes (kind, id, changed_at, is_pushed) VALUES (?, ?, ?, 1)', kind, id, changed_at);
}

/**
 * Brings the account's newer changes to the phone and returns whether there were any.
 * shortcut: reads the whole account every time, ask only for recent changes past about 1000 garments.
 */
export async function pull(db: SQLiteDatabase, cloud: Cloud) {
  const news = (await cloud.readRecords()).filter((record) => isNews(db, record));
  let hasFailed = false;
  const ready = await Promise.all(
    news.map(async ({ kind, id, data }) => {
      if (kind !== 'items' || !data) return true;
      // Added by a newer version of the app, this one could not show it.
      if (!CATEGORIES.some((category) => category === data.category)) return false;
      if (!data.image_path) return true;
      try {
        await cloud.downloadPhoto(id, String(data.image_path));
        return true;
      } catch {
        hasFailed = true;
        return false;
      }
    }),
  );

  let hasChanged = false;
  // Items first, the outfits refer to them.
  for (const kind of ['items', 'outfits', 'profile']) {
    news.forEach((record, index) => {
      if (record.kind !== kind || !ready[index]) return;
      // Left for the next time when an item is missing.
      if (kind === 'outfits' && record.data && !hasItems(db, record.id)) return;
      // The user may have changed it during the downloads.
      if (!isNews(db, record)) return;
      const photo =
        kind === 'items' && !record.data
          ? db.getFirstSync<{ image_path: string | null }>('SELECT image_path FROM items WHERE id = ?', record.id)
          : null;
      db.withTransactionSync(() => store(db, record));
      if (photo?.image_path) cloud.deleteLocalPhoto(photo.image_path);
      hasChanged = true;
    });
  }
  return { hasChanged, hasFailed };
}

type Change = Pick<CloudRecord, 'kind' | 'id' | 'changed_at'>;
type PhotoState = { image_path: string | null; is_photo_uploaded: number };

/** Sends the phone's own changes to the account. A photo always goes before the garment that shows it. */
export async function push(db: SQLiteDatabase, cloud: Cloud) {
  const changes = db.getAllSync<Change>('SELECT kind, id, changed_at FROM changes WHERE is_pushed = 0');
  if (changes.length === 0) return;
  const records: CloudRecord[] = [];
  let failure: unknown;
  for (const { kind, id, changed_at } of changes) {
    const photo =
      kind === 'items'
        ? db.getFirstSync<PhotoState>('SELECT image_path, is_photo_uploaded FROM items WHERE id = ?', id)
        : null;
    if (photo?.image_path && !photo.is_photo_uploaded) {
      try {
        await cloud.uploadPhoto(id, photo.image_path);
        db.runSync('UPDATE items SET is_photo_uploaded = 1 WHERE id = ?', id);
      } catch (error) {
        // One bad photo must not hold back the rest.
        failure = error;
        continue;
      }
    }
    const data = db.getFirstSync<Record<string, Value>>(`SELECT ${COLUMNS[kind].join(', ')} FROM ${kind} WHERE id = ?`, id);
    records.push({ kind, id, data: data && { ...data }, changed_at });
  }

  const deletedItems = records.filter(({ kind, data }) => kind === 'items' && !data).map(({ id }) => id);
  if (deletedItems.length > 0) await cloud.deleteCloudPhotos(deletedItems);
  await cloud.writeRecords(records);
  db.withTransactionSync(() => {
    for (const { kind, id, changed_at } of records) {
      // Changed again in the meantime, it stays for the next time.
      db.runSync('UPDATE changes SET is_pushed = 1 WHERE kind = ? AND id = ? AND changed_at = ?', kind, id, changed_at);
    }
  });
  if (failure) throw failure;
}
