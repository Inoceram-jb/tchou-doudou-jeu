import { BASE_COLORS } from '../models/palette';
import type { UmbrellaCarrier } from '../models/umbrella';
import type { AgentKind } from './agentKinds';

/**
 * Parapluies (addendum 0.3 §5), logique pure : les piétons et les enfants ouvrent le leur quand
 * l'averse commence et le referment à l'éclaircie. Pas le fermier, qui a son chapeau.
 */
export const UMBRELLA = {
  /** Un parapluie s'ouvre (ou se referme) en ce temps (s). */
  open: 0.5,
  /** Ils ne s'ouvrent pas tous ensemble : chacun attend jusqu'à ce délai (s). */
  stagger: 1.2,
  /** Une couleur de la palette par parapluie. */
  colors: BASE_COLORS.length,
} as const;

export function carriesUmbrella(kind: AgentKind): kind is UmbrellaCarrier {
  return kind === 'pedestrian' || kind === 'child';
}

/** Mélange les bits d'une graine (les graines voisines donnent des valeurs sans rapport). */
function mix(seed: number): number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}

/** Couleur du parapluie de l'agent de graine `seed` (rang dans `BASE_COLORS`), toujours la même. */
export function umbrellaColor(seed: number): number {
  return mix(seed) % UMBRELLA.colors;
}

const delay = (seed: number): number => ((mix(seed ^ 0x51ed27) % 1000) / 1000) * UMBRELLA.stagger;

export class Umbrellas {
  /** Secondes d'averse écoulées, plafonnées : monte sous la pluie, redescend à l'éclaircie. */
  private clock = 0;

  /** `raining` : les gouttes (ou les flocons) tombent. */
  update(dt: number, raining: boolean): void {
    const full = UMBRELLA.stagger + UMBRELLA.open;
    this.clock = Math.min(full, Math.max(0, this.clock + (raining ? dt : -dt)));
  }

  /** Un parapluie au moins est sorti. */
  get anyOpen(): boolean {
    return this.clock > 0;
  }

  /** Ouverture du parapluie de cet agent : 0 = rangé, 1 = grand ouvert. */
  openness(seed: number): number {
    const o = (this.clock - delay(seed)) / UMBRELLA.open;
    return o < 0 ? 0 : o > 1 ? 1 : o;
  }
}
