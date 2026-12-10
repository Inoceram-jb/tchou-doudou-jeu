/** Une photo gardée : son numéro (croissant), sa date (`Date.now`), le JPEG encadré. */
export interface PhotoRecord {
  readonly id: number;
  readonly takenAt: number;
  readonly blob: Blob;
}

/** Où dorment les photos : IndexedDB (`photoDb`), ou la mémoire le temps de la session. */
export interface PhotoBackend {
  /** Toutes les photos, dans n'importe quel ordre. */
  list(): Promise<PhotoRecord[]>;
  /** Ajoute une photo ; renvoie son numéro, plus grand que tous les précédents. */
  add(takenAt: number, blob: Blob): Promise<number>;
  remove(id: number): Promise<void>;
}

/** Le jeu garde les 12 dernières photos (addendum 0.2 §8). */
export const MAX_PHOTOS = 12;

/** Photos en mémoire : sans IndexedDB, elles durent le temps de la session. */
export class MemoryPhotoBackend implements PhotoBackend {
  private readonly photos: PhotoRecord[] = [];
  private nextId = 1;

  list(): Promise<PhotoRecord[]> {
    return Promise.resolve([...this.photos]);
  }

  add(takenAt: number, blob: Blob): Promise<number> {
    const id = this.nextId++;
    this.photos.push({ id, takenAt, blob });
    return Promise.resolve(id);
  }

  remove(id: number): Promise<void> {
    const i = this.photos.findIndex((p) => p.id === id);
    if (i >= 0) this.photos.splice(i, 1);
    return Promise.resolve();
  }
}

const newestFirst = (photos: PhotoRecord[]): PhotoRecord[] => photos.sort((a, b) => b.id - a.id);

/**
 * Les dernières photos (la plus ancienne part au-delà de 12). Une seule écriture à la fois :
 * chaque opération attend la précédente. Si le stockage échoue (ouverture refusée, quota…),
 * la session continue en mémoire, sans jamais d'erreur pour le jeu.
 */
export class PhotoStore {
  private backend: PhotoBackend = new MemoryPhotoBackend();
  private queue: Promise<unknown>;
  private countValue = 0;
  private persistentValue = true;

  constructor(
    opening: Promise<PhotoBackend>,
    private readonly max = MAX_PHOTOS,
  ) {
    this.queue = opening.then(
      (backend) => {
        this.backend = backend;
      },
      (error: unknown) => this.fallBack(error),
    );
    void this.list().catch(() => undefined);
  }

  /** Photos gardées (après la dernière opération terminée). */
  get count(): number {
    return this.countValue;
  }

  /** Faux une fois les photos repliées en mémoire (elles ne survivront pas à la session). */
  get persistent(): boolean {
    return this.persistentValue;
  }

  add(blob: Blob, takenAt: number): Promise<void> {
    return this.run(async (backend) => {
      await backend.add(takenAt, blob);
      const all = newestFirst(await backend.list());
      for (const old of all.slice(this.max)) await backend.remove(old.id);
      this.countValue = Math.min(all.length, this.max);
    });
  }

  /** La plus récente en premier. */
  list(): Promise<PhotoRecord[]> {
    return this.run(async (backend) => {
      const all = newestFirst(await backend.list());
      this.countValue = all.length;
      return all;
    });
  }

  remove(id: number): Promise<void> {
    return this.run(async (backend) => {
      await backend.remove(id);
      this.countValue = (await backend.list()).length;
    });
  }

  /** Après la précédente ; en cas d'échec du stockage, rejouée en mémoire. */
  private run<T>(op: (backend: PhotoBackend) => Promise<T>): Promise<T> {
    const next = this.queue.then(async () => {
      try {
        return await op(this.backend);
      } catch (error) {
        if (!this.persistentValue) throw error;
        this.fallBack(error);
        return op(this.backend);
      }
    });
    this.queue = next.catch(() => undefined);
    return next;
  }

  private fallBack(error: unknown): void {
    console.warn('Photos : stockage indisponible, photos gardées en mémoire.', error);
    this.backend = new MemoryPhotoBackend();
    this.persistentValue = false;
  }
}
