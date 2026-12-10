import type { Rng } from '../core/Rng';
import type { BaseColor } from '../models/palette';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS } from '../world/biomes';
import type { CountAnimal } from '../voice/voiceLines';

// ——— « Combien ? » ————————————————————————————————————————————————————————

export type CountEvent =
  | { readonly type: 'ask' }
  | { readonly type: 'appear'; readonly n: number }
  | { readonly type: 'result'; readonly n: number }
  | { readonly type: 'end' };

/** « On compte ? », puis un animal par seconde, puis le résultat ; les chiffres restent un peu. */
const ASK_SECONDS = 1.5;
const APPEAR_GAP = 1;
const RESULT_DELAY = 0.9;
const LINGER = 6;

/** Y a-t-il des animaux à compter dans ce biome (`countAnimals`, GDD §10.2) ? (sans tirage) */
export const canCountIn = (biome: BiomeId): boolean => BIOME_DEFS[biome].countAnimals.length > 0;

/** Un animal à compter pour ce biome, ou `null` (pas de défi « Combien ? » ici). */
export function countAnimalFor(biome: BiomeId, rng: Rng): CountAnimal | null {
  const list = BIOME_DEFS[biome].countAnimals;
  return list.length > 0 ? rng.pick(list) : null;
}

/**
 * Défi « Combien ? » (GDD §10.2), logique pure : un groupe d'animaux apparaît un par un avec
 * un chiffre au-dessus de chacun, la voix compte, puis « Trois moutons ! ». Aucune réponse
 * attendue : on regarde et on écoute.
 */
export class CountChallenge {
  private t = 0;
  private shown = 0;
  private step = 0;

  constructor(
    readonly animal: CountAnimal,
    readonly count: number,
  ) {}

  get done(): boolean {
    return this.step >= 3;
  }

  update(dt: number): CountEvent[] {
    const events: CountEvent[] = [];
    if (this.step === 0) {
      this.step = 1;
      events.push({ type: 'ask' });
    }
    this.t += dt;
    while (this.shown < this.count && this.t >= ASK_SECONDS + this.shown * APPEAR_GAP) {
      this.shown++;
      events.push({ type: 'appear', n: this.shown });
    }
    const result = ASK_SECONDS + (this.count - 1) * APPEAR_GAP + RESULT_DELAY;
    if (this.step === 1 && this.t >= result) {
      this.step = 2;
      events.push({ type: 'result', n: this.count });
    }
    if (this.step === 2 && this.t >= result + LINGER) {
      this.step = 3;
      events.push({ type: 'end' });
    }
    return events;
  }
}

// ——— « Où est… ? » ————————————————————————————————————————————————————————

export type ColorEvent =
  | { readonly type: 'ask' }
  /** Sifflé près de la bonne maison : grosse fête. */
  | { readonly type: 'found' }
  /** Passé devant sans siffler : fête quand même (« La voilà, la maison rouge ! »). */
  | { readonly type: 'passed' };

/** Le sifflet compte de 60 m avant la maison à 12 m après (avant de la loco). */
const FOUND_BEFORE = 60;
const FOUND_AFTER = 12;
/** La maison pulse à moins de … m. */
const PULSE_FROM = 150;

/**
 * Défi « Où est… ? » (GDD §10.2), logique pure. Jamais de mauvaise réponse : siffler près de
 * la maison fait une grosse fête ; sinon, on fait la fête quand même en passant devant.
 */
export class ColorChallenge {
  private state: 'idle' | 'asked' | 'done' = 'idle';
  private front = Number.NEGATIVE_INFINITY;

  constructor(
    /** Abscisse du chemin en face de la bonne maison. */
    readonly targetS: number,
    readonly color: BaseColor,
  ) {}

  get done(): boolean {
    return this.state === 'done';
  }

  /** La bonne maison pulse doucement à l'approche. */
  get pulsing(): boolean {
    return this.state === 'asked' && this.front >= this.targetS - PULSE_FROM;
  }

  start(): ColorEvent {
    this.state = 'asked';
    return { type: 'ask' };
  }

  whistle(front: number): ColorEvent | null {
    this.front = front;
    if (this.state !== 'asked') return null;
    if (front < this.targetS - FOUND_BEFORE || front > this.targetS + FOUND_AFTER) return null;
    this.state = 'done';
    return { type: 'found' };
  }

  update(front: number): ColorEvent | null {
    this.front = front;
    if (this.state !== 'asked' || front <= this.targetS + FOUND_AFTER) return null;
    this.state = 'done';
    return { type: 'passed' };
  }
}
