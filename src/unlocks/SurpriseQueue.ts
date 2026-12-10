import type { StickerPage } from '../stickers/catalog';
import type { SurpriseId } from './UnlockRules';

/** GDD §12 : chaque déblocage déclenche une cinématique de 5 s. */
export const CINEMATIC_SECONDS = 5;
/** Au plus ce temps (s) d'attente que la voix se libère avant de lancer la cinématique. */
export const MAX_WAIT = 4;

/** Fête d'une page d'autocollants complète (addendum 0.3 §7). */
export type PageParty = `page:${StickerPage}`;
/** Une cinématique de la file : une surprise débloquée, ou une fête de page. */
export type Cinematic = SurpriseId | PageParty;

export const isPageParty = (c: Cinematic): c is PageParty => c.startsWith('page:');

export interface QueueEvent {
  readonly started?: Cinematic;
  readonly ended?: Cinematic;
}

const NOTHING: QueueEvent = {};

/**
 * File des cinématiques (pure) : surprises et fêtes de page, une à la fois, sur la voie
 * seulement (`allowed` : ni dépôt, ni menu parent, ni fondu), de préférence quand la voix est
 * libre (`ready`), sans attendre plus de `MAX_WAIT` secondes.
 */
export class SurpriseQueue {
  private readonly waiting: Cinematic[] = [];
  private current: Cinematic | null = null;
  private elapsed = 0;
  private waited = 0;

  get showing(): Cinematic | null {
    return this.current;
  }

  push(ids: readonly Cinematic[]): void {
    for (const id of ids) {
      if (id !== this.current && !this.waiting.includes(id)) this.waiting.push(id);
    }
  }

  update(dt: number, ready: boolean, allowed = true): QueueEvent {
    if (this.current !== null) {
      this.elapsed += dt;
      if (this.elapsed < CINEMATIC_SECONDS) return NOTHING;
      const ended = this.current;
      this.current = null;
      return { ended };
    }
    if (this.waiting.length === 0 || !allowed) return NOTHING;
    this.waited += dt;
    if (!ready && this.waited < MAX_WAIT) return NOTHING;
    this.current = this.waiting.shift() as Cinematic;
    this.elapsed = 0;
    this.waited = 0;
    return { started: this.current };
  }
}
