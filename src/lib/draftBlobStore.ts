/**
 * Tiny IndexedDB-backed store for the one thing localStorage drafts
 * can't hold: a picked `File` (e.g. a payment receipt image). Keeps a
 * draft's file "attached" across a mobile tab being discarded in the
 * background, without ever uploading it to Storage before the user
 * actually submits (which would orphan it on an abandoned draft).
 *
 * Every function is best-effort: if IndexedDB is unavailable (older
 * browser, private mode, blocked) they resolve to a no-op/undefined
 * rather than throwing, so a caller never needs its own try/catch.
 */
const DB_NAME = "draft-blobs";
const DB_VERSION = 1;
const STORE_NAME = "blobs";

export type StoredDraftBlob = { blob: Blob; name: string; type: string };

function hasIndexedDB(): boolean {
  return typeof indexedDB !== "undefined";
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Persists a File for a draft key. Silently no-ops if IndexedDB is unavailable. */
export async function saveDraftBlob(key: string, file: File): Promise<void> {
  if (!hasIndexedDB()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ blob: file, name: file.name, type: file.type }, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Private mode / quota / unavailable — the draft just won't
    // include the receipt preview after a reload.
  }
}

/** Reads back a previously-saved blob, or undefined if there is none / IndexedDB failed. */
export async function loadDraftBlob(key: string): Promise<StoredDraftBlob | undefined> {
  if (!hasIndexedDB()) return undefined;
  try {
    const db = await openDb();
    const result = await new Promise<StoredDraftBlob | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result as StoredDraftBlob | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return undefined;
  }
}

/** Removes a saved blob for a draft key (submit succeeded, or the draft was reset). */
export async function deleteDraftBlob(key: string): Promise<void> {
  if (!hasIndexedDB()) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

/** Rebuilds a real File from a stored blob, so a restored draft's `receiptFile` is a proper File again. */
export function storedBlobToFile(stored: StoredDraftBlob): File {
  return new File([stored.blob], stored.name, { type: stored.type });
}
