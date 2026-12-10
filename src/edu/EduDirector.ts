import type { Rng } from '../core/Rng';
import type { BiomeId } from '../world/biomeIds';
import { canCountIn } from './challenges';

/** Moments d'éveil lancés par le directeur (les bornes, gares et aiguillages vivent seuls). */
export type MomentKind = 'balloon' | 'count' | 'color';

/**
 * Ordre des moments : les ballons-lettres reviennent souvent (compléter le prénom dans la
 * session, GDD §4), les défis des couleurs et du comptage s'intercalent.
 */
export const MOMENT_ORDER: readonly MomentKind[] = [
  'balloon',
  'color',
  'balloon',
  'count',
  'balloon',
];
/** Le premier moment arrive vite, puis un toutes les 1 à 2 min de trajet (GDD §10.1). */
export const FIRST_MOMENT: readonly [number, number] = [20, 35];
export const MOMENT_GAP: readonly [number, number] = [60, 120];
const RETRY_SECONDS = 4;

export interface DirectorContext {
  readonly biome: BiomeId;
  /** Un autre moment, une gare, une vache… : on attend. */
  readonly busy: boolean;
  /** Le temps ne compte que quand le train roule. */
  readonly moving: boolean;
}

/**
 * Chef d'orchestre de l'éveil (GDD §10.1), logique pure : un moment toutes les 1 à 2 minutes de
 * trajet, jamais pendant un autre. Un « Combien ? » impossible ici (ville, montagne) est gardé
 * pour plus tard, les autres moments continuent.
 */
export class EduDirector {
  private timer: number;
  private cursor = 0;
  private owedCount = false;
  private last: { cursor: number; owed: boolean } | null = null;

  constructor(private readonly rng: Rng) {
    this.timer = rng.range(...FIRST_MOMENT);
  }

  update(dt: number, ctx: DirectorContext): MomentKind | null {
    if (ctx.moving) this.timer -= dt;
    if (this.timer > 0 || ctx.busy) return null;
    this.last = { cursor: this.cursor, owed: this.owedCount };
    const countable = canCountIn(ctx.biome);
    let kind: MomentKind;
    if (this.owedCount && countable) {
      this.owedCount = false;
      kind = 'count';
    } else {
      kind = MOMENT_ORDER[this.cursor] as MomentKind;
      this.cursor = (this.cursor + 1) % MOMENT_ORDER.length;
      if (kind === 'count' && !countable) {
        this.owedCount = true;
        kind = MOMENT_ORDER[this.cursor] as MomentKind;
        this.cursor = (this.cursor + 1) % MOMENT_ORDER.length;
      }
    }
    this.timer = this.rng.range(...MOMENT_GAP);
    return kind;
  }

  /**
   * Le copilote vient de lancer un moment (GDD §11) : le prochain du directeur attend au moins
   * `seconds` s de trajet (jamais avancé).
   */
  postpone(seconds: number): void {
    this.timer = Math.max(this.timer, seconds);
  }

  /** Le dernier moment n'a pas pu être placé : on le reprend dans quelques secondes. */
  cancel(): void {
    if (this.last) {
      this.cursor = this.last.cursor;
      this.owedCount = this.last.owed;
      this.last = null;
    }
    this.timer = RETRY_SECONDS;
  }
}
