export type Shot = { id: string; guestId: string; capturedAt: string; photo: Blob };
export type Inventory = { saved: string[]; pending: string[] };

export class StorageError extends Error {}

// Safari 16.4–17.3 requires the executor form for callback-based browser APIs.
export function deferred<T>(): PromiseWithResolvers<T> {
  if (Promise.withResolvers) return Promise.withResolvers<T>();
  let resolve!: PromiseWithResolvers<T>["resolve"];
  let reject!: PromiseWithResolvers<T>["reject"];
  const promise = new Promise<T>((done, fail) => { resolve = done; reject = fail; });
  return { promise, resolve, reject };
}

// Keep the small inventory separate from the JPEGs. Even a full offline roll
// only needs one image in memory at a time when it uploads.
async function record<T>(key: string, update?: (value: T | undefined, store: IDBObjectStore) => T | undefined) {
  const { promise, resolve, reject } = deferred<T | undefined>();
  try {
    const open = indexedDB.open("once-film", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("rolls");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("rolls", update ? "readwrite" : "readonly");
      db.close();
      const store = tx.objectStore("rolls");
      const request = store.get(key);
      let value: T | undefined;
      request.onsuccess = () => {
        value = request.result;
        if (update) {
          value = update(value, store);
          if (value) store.put(value, key);
        }
      };
      tx.oncomplete = () => resolve(value);
      tx.onabort = () => reject(tx.error);
    };
    return await promise;
  } catch {
    throw new StorageError("Can’t access your roll. Allow site storage or free up space.");
  }
}

export const inventory = (guestId: string) => record<Inventory>(guestId);
export const nextShot = (id: string) => record<Shot>(`shot:${id}`);

export function enqueue(shot: Shot, limit: number) {
  return record<Inventory>(shot.guestId, (roll, store) => {
    // Check and claim the slot in one transaction, even across browser tabs.
    if (!roll || roll.saved.length + roll.pending.length >= limit) return roll;
    store.add(shot, `shot:${shot.id}`);
    roll.pending.push(shot.id);
    return roll;
  });
}

export function acknowledge(guestId: string, ids: string[]) {
  return record<Inventory>(guestId, (roll, store) => {
    // The server can commit just before we go offline and lose its response.
    const saved = new Set(roll?.saved);
    for (const id of ids) saved.add(id);
    const pending = [];
    for (const id of roll?.pending ?? []) {
      if (saved.has(id)) store.delete(`shot:${id}`);
      else pending.push(id);
    }
    return { saved: [...saved], pending };
  });
}
