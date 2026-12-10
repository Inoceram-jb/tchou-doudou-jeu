import type { Rng, WeightedEntry } from '../core/Rng';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS } from '../world/biomes';
import { DOLPHINS_AHEAD } from './dolphins';
import { seaBridgeWithin } from './dolphinVisits';

/** GDD §6.3 : un événement toutes les 30 à 60 s environ. */
export const EVENT_INTERVAL: readonly [number, number] = [30, 60];
/** Rien de possible maintenant (ex. pas de passage à niveau devant) : on réessaie bientôt. */
const RETRY_SECONDS = 5;
/** Le cortège attend à un passage à niveau situé à cette distance devant le train (m). */
export const CONVOY_AHEAD: readonly [number, number] = [60, 250];

export type SpontaneousEvent =
  | { readonly type: 'cowOnTrack' }
  | { readonly type: 'balloon'; readonly side: 1 | -1; readonly color: number }
  | { readonly type: 'herd'; readonly side: 1 | -1 }
  | { readonly type: 'plane'; readonly side: 1 | -1; readonly number: number }
  | { readonly type: 'convoy' }
  | { readonly type: 'shootingStar'; readonly side: 1 | -1 }
  | { readonly type: 'dolphins'; readonly side: 1 | -1; readonly seed: number };

export type EventType = SpontaneousEvent['type'];
export const EVENT_TYPES: readonly EventType[] = [
  'cowOnTrack',
  'balloon',
  'herd',
  'plane',
  'convoy',
  'shootingStar',
  // La mer (addendum 0.4, jalon D).
  'dolphins',
];

/**
 * Ce que `?event=` peut faire venir (debug) : un événement spontané, ou le Père Noël (0.8.1),
 * qui n'est d'aucun biome et vient de ses propres nuits (`life/santa`).
 */
export type ForcedEvent = EventType | 'santa';
export const FORCED_EVENTS: readonly ForcedEvent[] = [...EVENT_TYPES, 'santa'];

export interface EventContext {
  readonly biome: BiomeId;
  readonly night: boolean;
  /** Distance au prochain passage à niveau devant le train (m), ou `null`. */
  readonly crossingAhead: number | null;
  /** Distance au prochain pont de mer devant le train (m), ou `null`. */
  readonly seaBridgeAhead: number | null;
  /** Vitesse du train (m/s). */
  readonly speed: number;
}

/**
 * Ordonnanceur des événements spontanés (GDD §6.3), logique pure et seedée : vache sur la
 * voie, montgolfière, troupeau, avion à banderole (chiffre), cortège au passage à niveau,
 * étoiles filantes la nuit, dauphins devant un pont de mer. Les vues mettent chaque événement
 * en scène.
 */
export class SpontaneousEvents {
  private timer: number;
  private readonly table: WeightedEntry<EventType>[] = [];

  constructor(private readonly rng: Rng) {
    this.timer = rng.range(...EVENT_INTERVAL);
  }

  update(dt: number, ctx: EventContext): SpontaneousEvent | null {
    this.timer -= dt;
    if (this.timer > 0) return null;
    this.table.length = 0;
    const weights = BIOME_DEFS[ctx.biome].events;
    for (const type of EVENT_TYPES) {
      const weight = weights[type] ?? 0;
      if (weight > 0 && this.possible(type, ctx)) this.table.push({ item: type, weight });
    }
    if (this.table.length === 0) {
      this.timer = RETRY_SECONDS;
      return null;
    }
    this.timer = this.rng.range(...EVENT_INTERVAL);
    return this.make(this.rng.weighted(this.table));
  }

  private possible(type: EventType, ctx: EventContext): boolean {
    switch (type) {
      case 'shootingStar':
        return ctx.night;
      case 'cowOnTrack':
        // Seulement quand le train roule en avant (sinon elle n'aurait rien à arrêter).
        return !ctx.night && ctx.speed > 1;
      case 'convoy':
        return (
          !ctx.night &&
          ctx.crossingAhead !== null &&
          ctx.crossingAhead >= CONVOY_AHEAD[0] &&
          ctx.crossingAhead <= CONVOY_AHEAD[1]
        );
      case 'dolphins':
        return seaBridgeWithin(ctx, DOLPHINS_AHEAD);
      default:
        return !ctx.night;
    }
  }

  /** Crée un événement de ce type (tirages de côté, couleur, chiffre) ; debug `?event=`. */
  make(type: EventType): SpontaneousEvent {
    const side = this.rng.chance(0.5) ? 1 : -1;
    switch (type) {
      case 'cowOnTrack':
        return { type };
      case 'balloon':
        return { type, side, color: this.rng.int(0, 5) };
      case 'herd':
        return { type, side };
      case 'plane':
        return { type, side, number: this.rng.int(1, 10) };
      case 'convoy':
        return { type };
      case 'shootingStar':
        return { type, side };
      case 'dolphins':
        // La graine du banc : combien de dauphins, où chacun nage.
        return { type, side, seed: this.rng.int(1, 0x7fffffff) };
    }
  }
}
