import { migrate } from './migrations';
import { SAVE_KEY, type SaveData } from './schema';

/** Ce que la sauvegarde utilise de `localStorage` (remplaçable en test). */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface SaveStoreOptions {
  /** Programme une écriture différée ; renvoie une fonction d'annulation. */
  readonly schedule?: (fn: () => void) => () => void;
}

/** Écritures rapprochées regroupées (une rafale de coups de sifflet = une écriture). */
const WRITE_DELAY_MS = 800;

const defaultSchedule = (fn: () => void): (() => void) => {
  const id = setTimeout(fn, WRITE_DELAY_MS);
  return () => clearTimeout(id);
};

/**
 * Sauvegarde locale (GDD §14) : lecture défensive au démarrage, écriture différée après chaque
 * événement de progression, écriture immédiate quand la page est masquée. Toute erreur de
 * stockage (navigation privée, quota, accès refusé) laisse le jeu tourner en mémoire.
 */
export class SaveStore {
  private state: SaveData;
  private snapshot: Readonly<SaveData> | null = null;
  private cancelWrite: (() => void) | null = null;
  private dirty = false;
  private readonly schedule: (fn: () => void) => () => void;

  constructor(
    private readonly storage: StorageLike | null,
    options: SaveStoreOptions = {},
  ) {
    this.schedule = options.schedule ?? defaultSchedule;
    this.state = migrate(this.read());
  }

  /** Données courantes, gelées : toute modification passe par `update`. */
  get data(): Readonly<SaveData> {
    this.snapshot ??= deepFreeze(structuredClone(this.state));
    return this.snapshot;
  }

  /** Modifie la sauvegarde (le résultat est revalidé) et programme son écriture. */
  update(mutate: (draft: SaveData) => void): void {
    const draft = structuredClone(this.state);
    mutate(draft);
    this.state = migrate(draft);
    this.snapshot = null;
    this.dirty = true;
    if (!this.cancelWrite) {
      this.cancelWrite = this.schedule(() => {
        this.cancelWrite = null;
        this.flush();
      });
    }
  }

  /** Écrit tout de suite ce qui ne l'est pas encore. */
  flush(): void {
    this.cancelWrite?.();
    this.cancelWrite = null;
    if (!this.dirty) return;
    this.dirty = false;
    try {
      this.storage?.setItem(SAVE_KEY, JSON.stringify(this.state));
    } catch {
      // Stockage plein ou refusé : on continue en mémoire.
    }
  }

  /** Menu parent : repartir de zéro (écrit immédiatement). */
  reset(): void {
    this.state = migrate(null);
    this.snapshot = null;
    this.dirty = true;
    this.flush();
  }

  /** Écrit dès que la page est masquée ou quittée ; renvoie la fonction de détachement. */
  attach(doc: Document, win: Window): () => void {
    const onHidden = (): void => {
      if (doc.visibilityState === 'hidden') this.flush();
    };
    const onPageHide = (): void => this.flush();
    doc.addEventListener('visibilitychange', onHidden);
    win.addEventListener('pagehide', onPageHide);
    return () => {
      doc.removeEventListener('visibilitychange', onHidden);
      win.removeEventListener('pagehide', onPageHide);
    };
  }

  private read(): unknown {
    try {
      const text = this.storage?.getItem(SAVE_KEY);
      return text ? (JSON.parse(text) as unknown) : null;
    } catch {
      return null;
    }
  }
}

/** `localStorage` s'il est vraiment utilisable, sinon `null` (repli en mémoire). */
export function browserStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = '__petit-train.probe';
    s.setItem(probe, '1');
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const v of Object.values(value)) deepFreeze(v);
    Object.freeze(value);
  }
  return value;
}
