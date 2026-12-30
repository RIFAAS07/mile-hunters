/**
 * IndexedDB store for custom uploaded ringtones (.mp3/.wav/.m4a/.ogg)
 * and microphone-recorded voice clips used by Morning Stride alarms.
 *
 * IndexedDB supports much larger binary files than localStorage and works
 * offline in both PWAs and Capacitor Android APKs.
 */

const DB_NAME = 'morning_stride_alarm_audio_v1';
const STORE_NAME = 'clips';

export interface StoredAudioClip {
  key: string; // e.g. 'alarm_1' or 'draft'
  name: string;
  mimeType: string;
  blob: Blob;
  updatedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open audio database.'));
  });
}

export async function saveAudioClip(
  key: string,
  blob: Blob,
  name: string
): Promise<StoredAudioClip> {
  const db = await openDb();
  const record: StoredAudioClip = {
    key,
    name,
    mimeType: blob.type || 'audio/mpeg',
    blob,
    updatedAt: Date.now(),
  };
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error ?? new Error('Failed to save audio clip.'));
  });
}

export async function getAudioClip(key: string): Promise<StoredAudioClip | null> {
  try {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as StoredAudioClip | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('Failed to read audio clip.'));
    });
  } catch {
    return null;
  }
}

export async function deleteAudioClip(key: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore cleanup error
  }
}

export function alarmAudioKey(alarmId: number, kind: 'custom_audio' | 'recorded_voice'): string {
  return `alarm_${alarmId}_${kind}`;
}
