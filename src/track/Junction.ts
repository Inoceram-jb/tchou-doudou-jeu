import type { BaseColor } from '../models/palette';
import type { BiomeId } from '../world/biomeIds';
import type { Pose2, Segment } from './segments';
import type { TrackGenerator } from './TrackGenerator';

export type Side = 'left' | 'right';

/** Une branche d'aiguillage : sa couleur, son biome cible et sa voie prévisualisée. */
export interface Branch {
  readonly side: Side;
  readonly color: BaseColor;
  readonly biome: BiomeId;
  readonly segments: readonly Segment[];
  /** Générateur prêt à continuer la branche si elle est choisie. */
  readonly generator: TrackGenerator;
}

export interface Junction {
  readonly id: number;
  /** Abscisse de la pointe sur le chemin. */
  readonly s: number;
  readonly pose: Readonly<Pose2>;
  /** Hauteur de la voie à la pointe. */
  readonly y: number;
  readonly branches: Readonly<Record<Side, Branch>>;
}

/** Ce que le contrôleur doit savoir d'un aiguillage. */
export interface JunctionInfo {
  readonly id: number;
  readonly s: number;
  readonly colors: Readonly<Record<Side, BaseColor>>;
}

export type JunctionPhase = 'upcoming' | 'approaching' | 'locked' | 'passed';

export type JunctionEvent =
  | { readonly type: 'approach'; readonly side: Side; readonly color: BaseColor }
  | { readonly type: 'leave' }
  | { readonly type: 'select'; readonly side: Side; readonly color: BaseColor }
  | {
      readonly type: 'lock';
      readonly side: Side;
      readonly color: BaseColor;
      /** Vrai si l'enfant n'a rien choisi : la voix annonce quand même la couleur. */
      readonly announce: boolean;
    }
  | { readonly type: 'pass' };

/** GDD §5.4 : la bulle apparaît ≈ 6 s avant la pointe. */
export const APPROACH_SECONDS = 6;
export const MIN_APPROACH = 25;
export const MAX_APPROACH = 90;
/** GDD §5.4 : le choix se verrouille ≈ 1 s avant la pointe. */
export const LOCK_SECONDS = 1;
export const MIN_LOCK = 4;
/** Hystérésis avant d'annuler une approche en reculant. */
const LEAVE_MARGIN = 5;

export const approachDistance = (speed: number): number =>
  Math.min(MAX_APPROACH, Math.max(MIN_APPROACH, APPROACH_SECONDS * Math.abs(speed)));

export const lockDistance = (speed: number): number =>
  Math.max(MIN_LOCK, LOCK_SECONDS * Math.abs(speed));

/**
 * Déroulé d'un aiguillage côté joueur : approche, choix, verrou, passage.
 * Logique pure : avancée par l'abscisse et la vitesse du train.
 */
export class JunctionController {
  private current: JunctionPhase = 'upcoming';
  private chosen: Side;
  private choseDuringApproach = false;

  constructor(
    readonly info: JunctionInfo,
    defaultSide: Side,
  ) {
    this.chosen = defaultSide;
  }

  get phase(): JunctionPhase {
    return this.current;
  }

  get selection(): Side {
    return this.chosen;
  }

  update(frontS: number, speed: number, emit: (e: JunctionEvent) => void): void {
    const distance = this.info.s - frontS;
    switch (this.current) {
      case 'upcoming':
        if (speed >= 0 && distance > 0 && distance <= approachDistance(speed)) {
          this.current = 'approaching';
          this.choseDuringApproach = false;
          emit({ type: 'approach', side: this.chosen, color: this.colorOf(this.chosen) });
        }
        break;
      case 'approaching':
        if (distance <= lockDistance(speed)) {
          this.current = 'locked';
          emit({
            type: 'lock',
            side: this.chosen,
            color: this.colorOf(this.chosen),
            announce: !this.choseDuringApproach,
          });
        } else if (distance > approachDistance(speed) + LEAVE_MARGIN && speed < 0) {
          this.current = 'upcoming';
          emit({ type: 'leave' });
        }
        break;
      case 'locked':
        if (distance < 0) {
          this.current = 'passed';
          emit({ type: 'pass' });
        }
        break;
      case 'passed':
        break;
    }
  }

  /** Choix de l'enfant (croix ou stick) : seulement pendant l'approche. */
  select(side: Side, emit: (e: JunctionEvent) => void): boolean {
    if (this.current !== 'approaching') return false;
    if (side === this.chosen && this.choseDuringApproach) return false;
    this.choseDuringApproach = true;
    this.chosen = side;
    emit({ type: 'select', side, color: this.colorOf(side) });
    return true;
  }

  private colorOf(side: Side): BaseColor {
    return this.info.colors[side];
  }
}
