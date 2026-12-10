import type { PhotoBackend, PhotoRecord } from './PhotoStore';

/** Base IndexedDB des photos (addendum 0.2 §8) : `localStorage` est trop petit pour des images. */
export const PHOTO_DB = 'petit-train.photos';
const STORE = 'photos';
const VERSION = 1;

const done = <T>(request: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB'));
  });

/**
 * Ouvre la base des photos. Rejette sans IndexedDB (ou s'il est refusé) : `PhotoStore` garde
 * alors les photos en mémoire.
 */
export async function openPhotoDb(name = PHOTO_DB): Promise<PhotoBackend> {
  if (typeof indexedDB === 'undefined') throw new Error('IndexedDB absent');
  const request = indexedDB.open(name, VERSION);
  request.onupgradeneeded = () => {
    request.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
  };
  request.onblocked = () => console.warn('Photos : base bloquée par un autre onglet.');
  const db = await done(request);
  // Une version plus récente du jeu, dans un autre onglet, veut la base : on la lui laisse.
  db.onversionchange = () => db.close();
  const store = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  return {
    list: () => done(store('readonly').getAll() as IDBRequest<PhotoRecord[]>),
    add: async (takenAt, blob) => Number(await done(store('readwrite').add({ takenAt, blob }))),
    remove: async (id) => {
      await done(store('readwrite').delete(id));
    },
  };
}
