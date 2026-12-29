import type { SQLiteDatabase } from 'expo-sqlite';

import type { Profile } from './body';
import type { Garment, GarmentDetails } from './outfit';

/** Entry N upgrades the schema from version N to N + 1. Never edit a shipped entry, add a new one. */
const MIGRATIONS = [
  `CREATE TABLE profile (
     id INTEGER PRIMARY KEY CHECK (id = 1),
     height_cm REAL NOT NULL,
     weight_kg REAL NOT NULL,
     silhouette TEXT NOT NULL,
     skin_tone TEXT NOT NULL
   );
   CREATE TABLE items (
     id TEXT PRIMARY KEY NOT NULL,
     label TEXT NOT NULL,
     category TEXT NOT NULL,
     image_path TEXT, -- relative to the documents folder, NULL for the drawn samples
     colors TEXT NOT NULL DEFAULT '[]', -- JSON array
     pattern TEXT,
     styles TEXT NOT NULL DEFAULT '[]', -- JSON array
     seasons TEXT NOT NULL DEFAULT '[]', -- JSON array
     formality INTEGER CHECK (formality BETWEEN 1 AND 5),
     fit TEXT, -- JSON, relative to the body anchors
     is_on_avatar INTEGER NOT NULL DEFAULT 0,
     last_worn_at INTEGER,
     last_suggested_at INTEGER,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE outfits (
     id TEXT PRIMARY KEY NOT NULL,
     name TEXT,
     style TEXT,
     is_favorite INTEGER NOT NULL DEFAULT 0,
     created_at INTEGER NOT NULL
   );
   CREATE TABLE outfit_items (
     outfit_id TEXT NOT NULL REFERENCES outfits (id) ON DELETE CASCADE,
     item_id TEXT NOT NULL REFERENCES items (id) ON DELETE CASCADE,
     PRIMARY KEY (outfit_id, item_id)
   );
   CREATE INDEX outfit_items_by_item ON outfit_items (item_id);`,
  `ALTER TABLE items ADD COLUMN image_width INTEGER;
   ALTER TABLE items ADD COLUMN image_height INTEGER;`,
  // JSON, NULL shows the garment's own image.
  'ALTER TABLE items ADD COLUMN sketch TEXT;',
  // `silhouette` holds the build.
  "ALTER TABLE profile ADD COLUMN sex TEXT NOT NULL DEFAULT 'female';",
  // Until now only drawings had a kind, their shape.
  `ALTER TABLE items ADD COLUMN kind TEXT;
   UPDATE items SET kind = json_extract(sketch, '$.shape') WHERE sketch IS NOT NULL;`,
  // When each thing last changed, and whether the account knows. `is_on_avatar` and `last_suggested_at`
  // are left out below: they stay on the phone.
  `ALTER TABLE items ADD COLUMN is_photo_uploaded INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE changes (
     kind TEXT NOT NULL,
     id TEXT NOT NULL,
     changed_at INTEGER NOT NULL,
     is_pushed INTEGER NOT NULL DEFAULT 0,
     PRIMARY KEY (kind, id)
   );
   INSERT INTO changes (kind, id, changed_at)
     SELECT 'items', id, created_at FROM items
     UNION ALL SELECT 'outfits', id, created_at FROM outfits
     UNION ALL SELECT 'profile', id, CAST(unixepoch('subsec') * 1000 AS INTEGER) FROM profile;`,
  // The triggers note every change, always later than the one before it, even when another phone's clock
  // is ahead. The drops replace a first version of them.
  `DROP TRIGGER IF EXISTS items_insert; DROP TRIGGER IF EXISTS items_update; DROP TRIGGER IF EXISTS items_delete;
   DROP TRIGGER IF EXISTS outfits_insert; DROP TRIGGER IF EXISTS outfits_update; DROP TRIGGER IF EXISTS outfits_delete;
   DROP TRIGGER IF EXISTS profile_insert; DROP TRIGGER IF EXISTS profile_update; DROP TRIGGER IF EXISTS profile_delete;
   CREATE TRIGGER items_insert AFTER INSERT ON items BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('items', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER items_update AFTER UPDATE OF label, category, kind, image_path, image_width, image_height, colors, pattern, styles,
     seasons, sketch, last_worn_at, created_at ON items BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('items', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER items_delete AFTER DELETE ON items BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('items', old.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER outfits_insert AFTER INSERT ON outfits BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('outfits', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER outfits_update AFTER UPDATE OF created_at ON outfits BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('outfits', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER outfits_delete AFTER DELETE ON outfits BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('outfits', old.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER profile_insert AFTER INSERT ON profile BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('profile', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER profile_update AFTER UPDATE ON profile BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('profile', new.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;
   CREATE TRIGGER profile_delete AFTER DELETE ON profile BEGIN
     INSERT INTO changes (kind, id, changed_at) VALUES ('profile', old.id, CAST(unixepoch('subsec') * 1000 AS INTEGER))
       ON CONFLICT DO UPDATE SET changed_at = max(excluded.changed_at, changed_at + 1), is_pushed = 0;
   END;`,
];

type ItemRow = {
  id: string;
  label: string;
  category: string;
  kind: string | null;
  image_path: string | null;
  image_width: number;
  image_height: number;
  colors: string;
  pattern: string | null;
  styles: string;
  seasons: string;
  sketch: string | null;
  is_on_avatar: number;
  last_worn_at: number | null;
  last_suggested_at: number | null;
};

export function migrate(db: SQLiteDatabase) {
  db.execSync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const version = db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
  MIGRATIONS.slice(version).forEach((sql, index) => {
    db.withTransactionSync(() => {
      db.execSync(`${sql} PRAGMA user_version = ${version + index + 1};`);
    });
  });
}

/** `image` is null for the drawn samples, their drawings ship with the app. */
export type StoredGarment = Omit<Garment, 'image'> & { image: Garment['image'] | null };

const toGarment = (row: ItemRow): StoredGarment => ({
  id: row.id,
  label: row.label,
  category: row.category as Garment['category'],
  kind: row.kind as Garment['kind'],
  colors: JSON.parse(row.colors),
  pattern: (row.pattern ?? 'plain') as Garment['pattern'],
  styles: JSON.parse(row.styles),
  seasons: JSON.parse(row.seasons),
  sketch: row.sketch ? JSON.parse(row.sketch) : null,
  image: row.image_path ? { path: row.image_path, width: row.image_width, height: row.image_height } : null,
  lastWornAt: row.last_worn_at,
  lastSuggestedAt: row.last_suggested_at,
});

const readProfile = (db: SQLiteDatabase) =>
  db.getFirstSync<Profile>(
    `SELECT sex, height_cm AS heightCm, weight_kg AS weightKg, silhouette AS build, skin_tone AS skinTone
     FROM profile`,
  );

/** The mannequin's measurements, the garments, newest first, the ids on it, and the saved outfits, newest first. */
export function readWardrobe(db: SQLiteDatabase) {
  const items = db.getAllSync<ItemRow>('SELECT * FROM items ORDER BY created_at DESC, rowid');
  const saved = new Map<string, { ids: string[]; name: string }>();
  const rows = db.getAllSync<{ outfit_id: string; item_id: string; name: string | null }>(
    `SELECT outfit_id, item_id, name FROM outfit_items JOIN outfits ON outfits.id = outfit_id
     ORDER BY outfits.created_at DESC, outfits.rowid`,
  );
  for (const { outfit_id, item_id, name } of rows) {
    saved.set(outfit_id, { ids: [...(saved.get(outfit_id)?.ids ?? []), item_id], name: name ?? '' });
  }
  return {
    profile: readProfile(db),
    garments: items.map(toGarment),
    wornIds: items.filter(({ is_on_avatar }) => is_on_avatar === 1).map(({ id }) => id),
    saved: [...saved.values()],
  };
}

type OutfitIds = Pick<Garment, 'id'>[];

// The writes below run inside a transaction opened by the caller.

export function saveProfile(db: SQLiteDatabase, { sex, heightCm, weightKg, build, skinTone }: Profile) {
  db.runSync(
    `INSERT OR REPLACE INTO profile (id, sex, height_cm, weight_kg, silhouette, skin_tone)
     VALUES (1, ?, ?, ?, ?, ?)`,
    sex,
    heightCm,
    weightKg,
    build,
    skinTone,
  );
}

export function insertItem(db: SQLiteDatabase, garment: Garment, now: number) {
  const { id, label, category, kind, styles, seasons, pattern, sketch, colors, image } = garment;
  const photo = 'path' in image ? image : null;
  db.runSync(
    `INSERT INTO items (id, label, category, kind, styles, seasons, pattern, sketch, colors, image_path, image_width, image_height, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    label,
    category,
    kind,
    JSON.stringify(styles),
    JSON.stringify(seasons),
    pattern,
    sketch && JSON.stringify(sketch),
    JSON.stringify(colors),
    photo?.path ?? null,
    photo?.width ?? null,
    photo?.height ?? null,
    now,
  );
}

export function updateItem(db: SQLiteDatabase, id: string, details: GarmentDetails) {
  const { label, category, kind, styles, seasons, pattern, sketch } = details;
  db.runSync(
    'UPDATE items SET label = ?, category = ?, kind = ?, styles = ?, seasons = ?, pattern = ?, sketch = ? WHERE id = ?',
    label,
    category,
    kind,
    JSON.stringify(styles),
    JSON.stringify(seasons),
    pattern,
    sketch && JSON.stringify(sketch),
    id,
  );
}

/** Also deletes the saved outfits that use the item, half an outfit is not worth keeping. */
export function deleteItem(db: SQLiteDatabase, id: string) {
  db.runSync('DELETE FROM outfits WHERE id IN (SELECT outfit_id FROM outfit_items WHERE item_id = ?)', id);
  db.runSync('DELETE FROM items WHERE id = ?', id);
}

export function setAvatarOutfit(db: SQLiteDatabase, outfit: OutfitIds) {
  db.runSync('UPDATE items SET is_on_avatar = 0');
  for (const { id } of outfit) db.runSync('UPDATE items SET is_on_avatar = 1 WHERE id = ?', id);
}

export function markWorn(db: SQLiteDatabase, outfit: OutfitIds, now: number) {
  for (const { id } of outfit) db.runSync('UPDATE items SET last_worn_at = ? WHERE id = ?', now, id);
}

export function markSuggested(db: SQLiteDatabase, outfit: OutfitIds, now: number) {
  for (const { id } of outfit) db.runSync('UPDATE items SET last_suggested_at = ? WHERE id = ?', now, id);
}

/** Comes from the items, so saving the same outfit again only moves it to the front. */
const outfitId = (outfit: OutfitIds) => outfit.map(({ id }) => id).sort().join('+');

/** Without a `name`, an outfit that is already saved keeps its own. */
export function saveOutfit(db: SQLiteDatabase, outfit: OutfitIds, now: number, name: string | null = null) {
  const id = outfitId(outfit);
  db.runSync(
    `INSERT INTO outfits (id, created_at, name) VALUES (?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET created_at = excluded.created_at, name = coalesce(excluded.name, name)`,
    id,
    now,
    name,
  );
  for (const garment of outfit) {
    db.runSync('INSERT OR IGNORE INTO outfit_items (outfit_id, item_id) VALUES (?, ?)', id, garment.id);
  }
}

export function renameOutfit(db: SQLiteDatabase, outfit: OutfitIds, name: string) {
  // The trigger that notes changes for the account watches `created_at`, so it is written too, unchanged.
  db.runSync('UPDATE outfits SET name = ?, created_at = created_at WHERE id = ?', name, outfitId(outfit));
}

export function deleteOutfit(db: SQLiteDatabase, outfit: OutfitIds) {
  db.runSync('DELETE FROM outfits WHERE id = ?', outfitId(outfit));
}

export function deleteEverything(db: SQLiteDatabase) {
  db.execSync('DELETE FROM outfits; DELETE FROM items; DELETE FROM profile;');
}
