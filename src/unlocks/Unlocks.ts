import type { StickerPage } from '../stickers/catalog';
import { SurpriseQueue, type Cinematic } from './SurpriseQueue';
import { isSurpriseId, newlyEarned, type ProgressSnapshot, type SurpriseId } from './UnlockRules';

/** Ce que les surprises demandent au jeu. */
export interface UnlockHost {
  /** Progression sauvegardée, vue par les règles. */
  progress(): ProgressSnapshot;
  /** Surprises déjà débloquées (sauvegarde). */
  saved(): readonly string[];
  /** Enregistre de nouvelles surprises débloquées. */
  persist(ids: readonly SurpriseId[]): void;
  /** Cinématique (surprise ou fête de page) : début (confettis, fanfare…) et fin. */
  show(c: Cinematic): void;
  hide(c: Cinematic): void;
}

/**
 * Surprises (GDD §12) : vérifie la progression, enregistre ce qui est débloqué (cumul entre
 * sessions) et joue une cinématique de 5 s par surprise. `forced` (`?unlock=`, debug) : des
 * surprises débloquées pour la partie seulement, cinématique comprise, sans toucher à la
 * sauvegarde.
 */
export class Unlocks {
  private readonly queue = new SurpriseQueue();
  private readonly forced: ReadonlySet<SurpriseId>;

  constructor(
    private readonly host: UnlockHost,
    forced: readonly SurpriseId[] = [],
  ) {
    this.forced = new Set(forced);
    this.queue.push(forced.filter((id) => !host.saved().includes(id)));
  }

  /** La surprise est-elle disponible (dépôt, menu parent, monde) ? */
  has(id: SurpriseId): boolean {
    return this.forced.has(id) || this.host.saved().includes(id);
  }

  /** Surprises disponibles, dans l'ordre du GDD (debug, e2e). */
  list(): SurpriseId[] {
    const saved = this.host.saved().filter(isSurpriseId);
    return [...new Set([...saved, ...this.forced])];
  }

  get showing(): Cinematic | null {
    return this.queue.showing;
  }

  /** Page d'autocollants complète : sa fête prend son tour dans la file (rien d'enregistré). */
  celebratePage(page: StickerPage): void {
    this.queue.push([`page:${page}`]);
  }

  /** À appeler de temps en temps (et après un progrès) : débloque ce qui est mérité. */
  check(): void {
    const earned = newlyEarned(this.host.progress(), new Set(this.host.saved()));
    if (earned.length === 0) return;
    this.host.persist(earned);
    this.queue.push(earned.filter((id) => !this.forced.has(id)));
  }

  /**
   * `allowed` : sur la voie, sans pause (ni dépôt, ni menu parent, ni fondu) ; `ready` : la
   * voix est libre (sinon on attend un peu).
   */
  update(dt: number, ready: boolean, allowed: boolean): void {
    const e = this.queue.update(dt, ready, allowed);
    if (e.ended) this.host.hide(e.ended);
    if (e.started) this.host.show(e.started);
  }
}
