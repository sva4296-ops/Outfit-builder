import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import type { SQLiteDatabase } from 'expo-sqlite';

import { deletePhoto, hasPhoto, originalPath, readPhoto, storePhoto } from '@/lib/photo-files';
import { supabase } from '@/lib/supabase';
import { type Cloud, type CloudRecord, pull, push } from '@/lib/sync';

export type SyncStatus = 'syncing' | 'synced' | 'failed';

// The most rows Supabase returns at once.
const PAGE = 1000;

function openCloud(client: SupabaseClient, userId: string): Cloud {
  const photos = client.storage.from('clothes');
  const photoName = (id: string) => `${userId}/${id}.png`;
  const upload = async (name: string, path: string) => {
    const { error } = await photos.upload(name, await readPhoto(path), { contentType: 'image/png', upsert: true });
    if (error) throw error;
  };

  return {
    readRecords: async () => {
      const records: CloudRecord[] = [];
      for (;;) {
        const { data, error } = await client
          .from('records')
          .select('kind, id, data, changed_at')
          .eq('user_id', userId)
          .order('kind')
          .order('id')
          .range(records.length, records.length + PAGE - 1)
          .overrideTypes<CloudRecord[], { merge: false }>();
        if (error) throw error;
        records.push(...data);
        if (data.length < PAGE) return records;
      }
    },
    writeRecords: async (records) => {
      const { error } = await client.from('records').upsert(records.map((record) => ({ ...record, user_id: userId })));
      if (error) throw error;
    },
    uploadPhoto: async (id, path) => {
      await upload(photoName(id), path);
      // shortcut: other phones do not download it, nothing shows it yet. Do so once the app uses whole photos.
      if (hasPhoto(originalPath(path))) await upload(originalPath(photoName(id)), originalPath(path));
    },
    downloadPhoto: async (id, path) => {
      if (hasPhoto(path)) return;
      const { data, error } = await photos.createSignedUrl(photoName(id), 60);
      if (error) throw error;
      // Through the cache, because a broken download may leave half a file behind.
      const file = await File.downloadFileAsync(data.signedUrl, new File(Paths.cache, `${randomUUID()}.png`));
      storePhoto(file.uri, id);
      file.delete();
    },
    deleteCloudPhotos: async (ids) => {
      const { error } = await photos.remove(ids.map(photoName).flatMap((name) => [name, originalPath(name)]));
      if (error) throw error;
    },
    deleteLocalPhoto: deletePhoto,
  };
}

/** Keeps the phone and the account alike. The phone works without it, and what fails is tried again next time. */
export function createSync(
  db: SQLiteDatabase,
  userId: string,
  { onPulled, onStatus }: { onPulled: () => void; onStatus: (status: SyncStatus) => void },
) {
  const cloud = supabase && openCloud(supabase, userId);
  let isRunning = false;
  let isWanted = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const run = async () => {
    isWanted = true;
    if (!cloud || isRunning) return;
    isRunning = true;
    onStatus('syncing');
    try {
      let hasFailed = false;
      while (isWanted) {
        isWanted = false;
        const pulled = await pull(db, cloud);
        if (pulled.hasChanged) onPulled();
        await push(db, cloud);
        hasFailed = pulled.hasFailed;
      }
      onStatus(hasFailed ? 'failed' : 'synced');
    } catch {
      onStatus('failed');
    } finally {
      isRunning = false;
    }
  };

  const stop = () => clearTimeout(timer);
  return {
    run,
    /** Waits for a pause, so that several quick changes go together. */
    runSoon: () => {
      stop();
      timer = setTimeout(run, 2000);
    },
    stop,
  };
}
