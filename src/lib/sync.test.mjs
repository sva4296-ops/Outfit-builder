import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import {
  deleteEverything, deleteItem, deleteOutfit, insertItem, markWorn, migrate, readWardrobe, renameOutfit, saveOutfit, saveProfile, setAvatarOutfit, updateItem,
} from './database.ts';
import { pull, push } from './sync.ts';

function openPhone() {
  const native = new DatabaseSync(':memory:');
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
  };
  migrate(db);
  return { db, photos: new Set() };
}

function createAccount() {
  const records = new Map();
  const photos = new Set();
  const account = { records, photos, uploads: 0, isPhotoBroken: false };
  account.sync = async (phone) => {
    const cloud = {
      readRecords: async () => structuredClone([...records.values()]),
      writeRecords: async (sent) => {
        for (const record of structuredClone(sent)) {
          const key = `${record.kind}/${record.id}`;
          // Like the trigger in the SQL migration.
          if (!(record.changed_at < records.get(key)?.changed_at)) records.set(key, record);
        }
      },
      uploadPhoto: async (id) => {
        if (account.isPhotoBroken) throw new Error('upload');
        account.uploads += 1;
        photos.add(id);
      },
      downloadPhoto: async (id, path) => {
        if (!photos.has(id)) throw new Error('download');
        phone.photos.add(path);
      },
      deleteCloudPhotos: async (ids) => ids.forEach((id) => photos.delete(id)),
      deleteLocalPhoto: (path) => phone.photos.delete(path),
    };
    const pulled = await pull(phone.db, cloud);
    await push(phone.db, cloud);
    return pulled;
  };
  return account;
}

const details = { kind: null, styles: ['casual'], seasons: [], pattern: 'plain', sketch: null, colors: ['#112233'] };
const shirt = { ...details, id: 'shirt', label: 'Shirt', category: 'top', image: { path: 'clothes/shirt.png', width: 3, height: 4 } };
const jeans = { ...details, id: 'jeans', label: 'Jeans', category: 'bottom', image: { viewBox: '', svg: '' } };
const profile = { sex: 'male', heightCm: 180, weightKg: 75, build: 'athletic', skinTone: '#B98A62' };
const labels = ({ db }) => readWardrobe(db).garments.map(({ label }) => label);

async function twoPhones() {
  const account = createAccount();
  const [first, second] = [openPhone(), openPhone()];
  insertItem(first.db, jeans, 1);
  insertItem(first.db, shirt, 2);
  saveOutfit(first.db, [jeans, shirt], 3);
  saveProfile(first.db, profile);
  await account.sync(first);
  await account.sync(second);
  return { account, first, second };
}

test('a new phone gets the clothes, photos, outfits and mannequin', async () => {
  const { account, first, second } = await twoPhones();
  assert.deepEqual(readWardrobe(second.db), readWardrobe(first.db));
  assert.deepEqual([...second.photos], ['clothes/shirt.png']);
  // Nothing is left to send, and nothing travels twice.
  assert.equal(second.db.getFirstSync('SELECT count(*) AS n FROM changes WHERE is_pushed = 0').n, 0);
  assert.deepEqual(await account.sync(first), { hasChanged: false, hasFailed: false });
  updateItem(first.db, 'shirt', { ...shirt, label: 'New' });
  await account.sync(first);
  assert.equal(account.uploads, 1);
});

test('the newest change wins, whichever phone syncs first', async () => {
  const { account, first, second } = await twoPhones();
  updateItem(first.db, 'shirt', { ...shirt, label: 'Older' });
  updateItem(second.db, 'shirt', { ...shirt, label: 'Newer' });
  second.db.runSync("UPDATE changes SET changed_at = changed_at + 1000 WHERE id = 'shirt'");
  for (const phone of [second, first, second]) await account.sync(phone);
  assert.deepEqual([labels(first), labels(second)], [['Newer', 'Jeans'], ['Newer', 'Jeans']]);
  // The first phone's clock is behind now, its next change still counts.
  updateItem(first.db, 'shirt', { ...shirt, label: 'Newest' });
  for (const phone of [first, second]) await account.sync(phone);
  assert.deepEqual(labels(second), ['Newest', 'Jeans']);
});

test('deleting reaches the account and the other phone, with photo and outfits', async () => {
  const { account, first, second } = await twoPhones();
  deleteItem(first.db, 'shirt');
  for (const phone of [first, second]) await account.sync(phone);
  assert.deepEqual([labels(second), readWardrobe(second.db).saved], [['Jeans'], []]);
  assert.deepEqual([account.photos.size, second.photos.size], [0, 0]);

  deleteEverything(first.db);
  for (const phone of [first, second]) await account.sync(phone);
  assert.deepEqual(readWardrobe(second.db), { profile: null, garments: [], wornIds: [], saved: [] });
  assert.ok([...account.records.values()].every(({ data }) => data === null));
});

test('the name of an outfit reaches the other phone', async () => {
  const { account, first, second } = await twoPhones();
  renameOutfit(first.db, [jeans, shirt], 'Office');
  for (const phone of [first, second]) await account.sync(phone);
  assert.equal(readWardrobe(second.db).saved[0].name, 'Office');
});

test('unsaving an outfit reaches the other phone and keeps the clothes, saving it again brings it back', async () => {
  const { account, first, second } = await twoPhones();
  deleteOutfit(first.db, [shirt, jeans]);
  for (const phone of [first, second]) await account.sync(phone);
  assert.deepEqual([labels(second), readWardrobe(second.db).saved], [['Shirt', 'Jeans'], []]);
  saveOutfit(first.db, [jeans, shirt], 5);
  for (const phone of [first, second]) await account.sync(phone);
  assert.equal(readWardrobe(second.db).saved.length, 1);
});

test('what the mannequin wears stays on the phone, wearing today travels', async () => {
  const { account, first, second } = await twoPhones();
  setAvatarOutfit(first.db, [jeans]);
  assert.equal(first.db.getFirstSync('SELECT count(*) AS n FROM changes WHERE is_pushed = 0').n, 0);
  markWorn(first.db, [jeans], 9);
  for (const phone of [first, second]) await account.sync(phone);
  const { wornIds, garments } = readWardrobe(second.db);
  assert.deepEqual([wornIds, garments[1].lastWornAt], [[], 9]);
});

test('a failed photo holds back only its garment, until it works', async () => {
  const account = createAccount();
  const [first, second] = [openPhone(), openPhone()];
  insertItem(first.db, jeans, 1);
  insertItem(first.db, shirt, 2);
  account.isPhotoBroken = true;
  await assert.rejects(account.sync(first));
  await account.sync(second);
  assert.deepEqual(labels(second), ['Jeans']);

  account.isPhotoBroken = false;
  await account.sync(first);
  const kept = [...account.photos];
  account.photos.clear();
  assert.equal((await account.sync(second)).hasFailed, true);
  assert.deepEqual(labels(second), ['Jeans']);
  kept.forEach((id) => account.photos.add(id));
  await account.sync(second);
  assert.deepEqual(labels(second), ['Shirt', 'Jeans']);
});

test('clothes of a category this version does not know are left alone', async () => {
  const { account, second } = await twoPhones();
  account.records.set('items/x', { kind: 'items', id: 'x', data: { label: 'X', category: 'cape', created_at: 1 }, changed_at: 5 });
  assert.equal((await account.sync(second)).hasChanged, false);
});
