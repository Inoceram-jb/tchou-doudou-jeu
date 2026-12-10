import { describe, expect, it } from 'vitest';
import {
  MAX_PHOTOS,
  MemoryPhotoBackend,
  PhotoStore,
  type PhotoBackend,
} from '../../../src/photo/PhotoStore';

const jpeg = (label: string) => new Blob([label], { type: 'image/jpeg' });
const labels = async (store: PhotoStore) =>
  Promise.all((await store.list()).map((p) => p.blob.text()));

/** Un stockage qui s'ouvre, puis refuse d'écrire (IndexedDB plein, navigation privée…). */
const broken: PhotoBackend = {
  list: () => Promise.resolve([]),
  add: () => Promise.reject(new Error('quota')),
  remove: () => Promise.reject(new Error('remove')),
};

describe('PhotoStore — les dernières photos (addendum 0.2 §8)', () => {
  it('la plus récente en premier, avec sa date', async () => {
    const store = new PhotoStore(Promise.resolve(new MemoryPhotoBackend()));
    await store.add(jpeg('a'), 1000);
    await store.add(jpeg('b'), 2000);
    expect(await labels(store)).toEqual(['b', 'a']);
    expect((await store.list()).map((p) => p.takenAt)).toEqual([2000, 1000]);
    expect(store.count).toBe(2);
  });

  it(`au-delà de ${MAX_PHOTOS}, la plus ancienne part`, async () => {
    const backend = new MemoryPhotoBackend();
    const store = new PhotoStore(Promise.resolve(backend));
    for (let i = 0; i <= MAX_PHOTOS; i++) await store.add(jpeg(`p${i}`), i);
    const kept = await labels(store);
    expect(kept).toHaveLength(MAX_PHOTOS);
    expect(kept[0]).toBe(`p${MAX_PHOTOS}`);
    expect(kept).not.toContain('p0');
    expect((await backend.list()).length).toBe(MAX_PHOTOS);
    expect(store.count).toBe(MAX_PHOTOS);
  });

  it('supprimer une photo', async () => {
    const store = new PhotoStore(Promise.resolve(new MemoryPhotoBackend()));
    await store.add(jpeg('a'), 1);
    await store.add(jpeg('b'), 2);
    const [newest] = await store.list();
    await store.remove(newest!.id);
    expect(await labels(store)).toEqual(['a']);
    expect(store.count).toBe(1);
  });

  it('les écritures passent l’une après l’autre, même lancées sans attendre', async () => {
    const store = new PhotoStore(Promise.resolve(new MemoryPhotoBackend()));
    const adds = Array.from({ length: MAX_PHOTOS + 3 }, (_, i) => store.add(jpeg(`p${i}`), i));
    await Promise.all(adds);
    const kept = await labels(store);
    expect(kept).toHaveLength(MAX_PHOTOS);
    expect(kept[0]).toBe(`p${MAX_PHOTOS + 2}`);
  });

  it('les photos déjà gardées comptent dès l’ouverture', async () => {
    const backend = new MemoryPhotoBackend();
    await backend.add(1, jpeg('ancienne'));
    const store = new PhotoStore(Promise.resolve(backend));
    expect(await labels(store)).toEqual(['ancienne']);
    expect(store.count).toBe(1);
  });

  it('sans stockage (ouverture refusée), les photos restent en mémoire', async () => {
    const store = new PhotoStore(Promise.reject(new Error('pas d’IndexedDB')));
    await store.add(jpeg('a'), 1);
    expect(await labels(store)).toEqual(['a']);
    expect(store.persistent).toBe(false);
  });

  it('un stockage qui échoue en cours de route : la session continue en mémoire', async () => {
    const store = new PhotoStore(Promise.resolve(broken));
    await store.list();
    expect(store.persistent).toBe(true);
    await store.add(jpeg('a'), 1);
    await store.add(jpeg('b'), 2);
    expect(await labels(store)).toEqual(['b', 'a']);
    expect(store.persistent).toBe(false);
  });
});
