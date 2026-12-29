import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, test } from 'node:test';

import {
  deleteEverything,
  deleteItem,
  insertItem,
  markSuggested,
  markWorn,
  migrate,
  readWardrobe,
  renameOutfit,
  saveOutfit,
  saveProfile,
  setAvatarOutfit,
  updateItem,
} from './database.ts';

const folder = mkdtempSync(join(tmpdir(), 'wardrobe-'));
after(() => rmSync(folder, { recursive: true }));

// The few expo-sqlite methods the app uses, on top of Node's own SQLite.
function open(name) {
  const native = new DatabaseSync(join(folder, name), { enableForeignKeyConstraints: false });
  const db = {
    execSync: (sql) => native.exec(sql),
    runSync: (sql, ...params) => native.prepare(sql).run(...params),
    getAllSync: (sql, ...params) => native.prepare(sql).all(...params),
    getFirstSync: (sql, ...params) => native.prepare(sql).get(...params) ?? null,
    withTransactionSync(task) {
      native.exec('BEGIN');
      try {
        task();
        native.exec('COMMIT');
      } catch (error) {
        native.exec('ROLLBACK');
        throw error;
      }
    },
    close: () => native.close(),
  };
  migrate(db);
  return db;
}

const details = { kind: null, styles: [], seasons: [], pattern: 'plain', sketch: null, colors: [], lastWornAt: null, lastSuggestedAt: null };
const drawing = { viewBox: '0 0 1 1', svg: '' };
const shirt = {
  ...details,
  id: 'shirt',
  label: 'Cămașă',
  category: 'top',
  styles: ['elegant'],
  seasons: ['summer', 'spring'],
  colors: ['#FFFFFF'],
  image: { path: 'clothes/shirt.png', width: 300, height: 400 },
};
const jeans = { ...details, id: 'jeans', label: 'Blugi', category: 'bottom', image: drawing };
const dress = { ...details, id: 'dress', label: 'Rochie', category: 'dress', image: drawing };

test('everything survives closing and reopening', () => {
  const first = open('reopen.db');
  [shirt, jeans, dress].forEach((garment) => insertItem(first, garment, 1));
  setAvatarOutfit(first, [dress]);
  setAvatarOutfit(first, [jeans, shirt]);
  saveOutfit(first, [jeans, shirt], 2);
  const profile = { sex: 'male', heightCm: 180, weightKg: 75, build: 'athletic', skinTone: '#B98A62' };
  saveProfile(first, { ...profile, heightCm: 170 });
  saveProfile(first, profile);
  first.close();

  const second = open('reopen.db');
  const wardrobe = readWardrobe(second);
  assert.deepEqual({ ...wardrobe, profile: { ...wardrobe.profile } }, {
    profile,
    garments: [shirt, { ...jeans, image: null }, { ...dress, image: null }],
    wornIds: ['shirt', 'jeans'],
    saved: [{ ids: ['jeans', 'shirt'], name: '' }],
  });
  second.close();
});

test('saving the same outfit again moves it to the front instead of duplicating it', () => {
  const db = open('save.db');
  [shirt, jeans, dress].forEach((garment) => insertItem(db, garment, 1));
  saveOutfit(db, [jeans, shirt], 2);
  saveOutfit(db, [dress], 3);
  saveOutfit(db, [shirt, jeans], 4);
  assert.deepEqual(readWardrobe(db).saved.map(({ ids }) => ids.toSorted()), [['jeans', 'shirt'], ['dress']]);
});

test('an outfit keeps its name when it is saved again without one, and its place when it is renamed', () => {
  const db = open('names.db');
  [shirt, jeans, dress].forEach((garment) => insertItem(db, garment, 1));
  const names = () => readWardrobe(db).saved.map(({ name }) => name);
  saveOutfit(db, [jeans, shirt], 2, 'Birou');
  saveOutfit(db, [jeans, shirt], 3);
  saveOutfit(db, [dress], 4);
  assert.deepEqual(names(), ['', 'Birou']);
  renameOutfit(db, [shirt, jeans], 'Vineri');
  assert.deepEqual(names(), ['', 'Vineri']);
  saveOutfit(db, [jeans, shirt], 5, '');
  assert.deepEqual(names(), ['', '']);
});

test('an outfit with an unknown item is refused and leaves nothing behind', () => {
  const db = open('unknown.db');
  assert.throws(() => db.withTransactionSync(() => saveOutfit(db, [shirt], 1)));
  assert.equal(db.getFirstSync('SELECT count(*) AS n FROM outfits').n, 0);
});

test('marks only the worn items, and deletes everything', () => {
  const db = open('delete.db');
  [shirt, jeans].forEach((garment) => insertItem(db, garment, 1));
  markWorn(db, [shirt], 5);
  assert.deepEqual(
    db.getAllSync('SELECT last_worn_at AS at FROM items ORDER BY id').map(({ at }) => at),
    [null, 5],
  );
  saveOutfit(db, [shirt], 2);
  deleteEverything(db);
  assert.deepEqual(readWardrobe(db), { profile: null, garments: [], wornIds: [], saved: [] });
  assert.equal(db.getFirstSync('SELECT count(*) AS n FROM outfit_items').n, 0);
});

test('remembers when a garment was worn and suggested', () => {
  const db = open('recent.db');
  insertItem(db, shirt, 1);
  markWorn(db, [shirt], 5);
  markSuggested(db, [shirt], 6);
  const [{ lastWornAt, lastSuggestedAt }] = readWardrobe(db).garments;
  assert.deepEqual([lastWornAt, lastSuggestedAt], [5, 6]);
});

test('editing keeps the photo, deleting takes along the outfits that use the item', () => {
  const db = open('edit.db');
  [shirt, jeans, dress].forEach((garment) => insertItem(db, garment, 1));
  const edited = { label: 'Bluză', category: 'dress', kind: 'long-dress', styles: ['sport'], seasons: [], pattern: 'bold', sketch: { color: '#112233' } };
  updateItem(db, 'shirt', edited);
  assert.deepEqual(readWardrobe(db).garments[0], { ...shirt, ...edited });

  saveOutfit(db, [jeans, shirt], 2);
  saveOutfit(db, [dress], 3);
  deleteItem(db, 'shirt');
  assert.deepEqual(readWardrobe(db).saved, [{ ids: ['dress'], name: '' }]);
  assert.equal(readWardrobe(db).garments.length, 2);
});

test('clothes saved before kinds existed keep the shape of their drawing as their kind', () => {
  const db = open('kinds.db');
  insertItem(db, jeans, 1);
  insertItem(db, { ...shirt, sketch: { shape: 'sweater', color: '#112233' } }, 2);
  // Back to the version before the column.
  db.execSync(`DROP TRIGGER items_insert; DROP TRIGGER items_update; DROP TRIGGER items_delete;
    DROP TRIGGER outfits_insert; DROP TRIGGER outfits_update; DROP TRIGGER outfits_delete;
    DROP TRIGGER profile_insert; DROP TRIGGER profile_update; DROP TRIGGER profile_delete; DROP TABLE changes;
    ALTER TABLE items DROP COLUMN is_photo_uploaded; ALTER TABLE items DROP COLUMN kind; PRAGMA user_version = 4;`);
  migrate(db);
  assert.deepEqual(readWardrobe(db).garments.map(({ kind }) => kind), ['sweater', null]);
});
