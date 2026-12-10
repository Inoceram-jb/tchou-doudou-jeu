import type { TrackPath } from '../track/TrackPath';
import type { Consist } from './Consist';
import { SpeedController, SpeedGovernor } from './SpeedController';

/** Décélération du freinage automatique devant le heurtoir (m/s²). */
export const BUFFER_DECEL = 2.5;
/** Vitesse d'accostage minimale : le train vient bien toucher le ressort (« boing »). */
const BUFFER_CREEP = 0.35;

export interface TrainListener {
  /** Le train vient de toucher le heurtoir en marche arrière. */
  onBufferStop?(): void;
}

/**
 * Abscisse de l'avant d'un train recomposé (sortie du dépôt) : on garde la place actuelle si
 * le nouveau convoi tient dans l'historique de voie, sinon on avance juste assez.
 */
export function placeRecomposedFront(
  currentFront: number,
  totalLength: number,
  startS: number,
  endS: number,
): number {
  return Math.min(endS, Math.max(currentFront, startS + totalLength + 1));
}

/**
 * Le train sur son chemin : abscisse de l'avant, vitesse (crans + gouverneur), heurtoir.
 * Logique pure, avancée par pas fixes ; le rendu interpole entre deux pas.
 */
export class Train {
  readonly speedController = new SpeedController();
  readonly governor = new SpeedGovernor();
  private front: number;
  private previous: number;
  private touchingBuffer = false;
  private readonly bufferLimits = { forward: Infinity, backward: Infinity };

  constructor(
    private readonly path: TrackPath,
    readonly consist: Consist,
    frontS: number,
    private readonly listener: TrainListener = {},
  ) {
    this.front = frontS;
    this.previous = frontS;
  }

  get frontS(): number {
    return this.front;
  }

  get previousFrontS(): number {
    return this.previous;
  }

  get tailS(): number {
    return this.front - this.consist.totalLength;
  }

  /** La queue ne peut pas reculer au-delà du début de l'historique conservé. */
  get minFrontS(): number {
    return this.path.startS + this.consist.totalLength;
  }

  /** Pose le train à l'arrêt, l'avant en `s` (rechargé verrouillé : il dort dans sa remise). */
  placeAt(s: number): void {
    this.front = Math.min(Math.max(s, this.minFrontS), this.path.endS);
    this.previous = this.front;
    this.speedController.stop();
  }

  interpolatedFrontS(alpha: number): number {
    return this.previous + (this.front - this.previous) * alpha;
  }

  update(dt: number): void {
    const room = Math.max(0, this.front - this.minFrontS);
    this.bufferLimits.backward = Math.max(BUFFER_CREEP, Math.sqrt(2 * BUFFER_DECEL * room));
    this.governor.set('heurtoir', this.bufferLimits);
    this.speedController.update(dt, this.governor.limits);

    this.previous = this.front;
    let s = this.front + this.speedController.speed * dt;
    if (s <= this.minFrontS) {
      s = this.minFrontS;
      if (!this.touchingBuffer && this.speedController.speed < 0) {
        this.touchingBuffer = true;
        this.speedController.stop();
        this.speedController.forceNotch(0);
        this.listener.onBufferStop?.();
      }
    } else if (s > this.minFrontS + 0.5) {
      this.touchingBuffer = false;
    }
    this.front = Math.min(s, this.path.endS);
  }
}
