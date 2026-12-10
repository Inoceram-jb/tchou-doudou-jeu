import type { Action, ActionPhase } from '../input/actions';

/** Crans de vitesse (GDD §3.1) : RECUL, ARRÊT, LENT, MOYEN, RAPIDE. */
export type Notch = -1 | 0 | 1 | 2 | 3;

/** Vitesse cible de chaque cran, en m/s (négative = marche arrière). */
export const NOTCH_SPEED: Readonly<Record<Notch, number>> = {
  [-1]: -3,
  0: 0,
  1: 4,
  2: 8,
  3: 13,
};

/** Un changement de cran au plus toutes les 250 ms, toutes actions confondues. */
export const NOTCH_CHANGE_MS = 250;
/** Constante de temps de l'inertie : ≈ 96 % de la vitesse cible en 1 s. */
export const SPEED_TIME_CONSTANT = 0.3;
const SNAP = 0.02;

/** Plafonds de vitesse (valeurs absolues, m/s) imposés par le monde. */
export interface SpeedLimits {
  readonly forward: number;
  readonly backward: number;
}

export const NO_LIMITS: SpeedLimits = { forward: Infinity, backward: Infinity };

/**
 * Intention du conducteur (le cran) et vitesse réelle, lissée par une inertie courte.
 * Les limites du gouverneur sont des plafonds durs : chaque source fournit elle-même un
 * profil doux (ex. freinage à décélération constante devant le heurtoir).
 */
export class SpeedController {
  private currentNotch: Notch = 0;
  private currentSpeed = 0;
  private lastChangeMs = Number.NEGATIVE_INFINITY;
  private driven: number | null = null;
  private minNotch: Notch = -1;

  get notch(): Notch {
    return this.currentNotch;
  }

  get speed(): number {
    return this.currentSpeed;
  }

  /** Applique une action du joueur. Renvoie vrai si le cran a changé. */
  handle(action: Action, phase: ActionPhase, nowMs: number): boolean {
    if (action !== 'ACCELERATE' && action !== 'BRAKE') return false;
    if (nowMs - this.lastChangeMs < NOTCH_CHANGE_MS) return false;
    const next = action === 'ACCELERATE' ? this.up() : this.down(phase);
    if (next === this.currentNotch) return false;
    this.currentNotch = next;
    this.lastChangeMs = nowMs;
    return true;
  }

  forceNotch(notch: Notch): void {
    this.currentNotch = notch;
  }

  /**
   * Recul permis ou non (fin douce : le train doit rejoindre la remise). Interdit pendant un
   * recul : le train repart au cran 1.
   */
  allowReverse(allowed: boolean): void {
    this.minNotch = allowed ? -1 : 0;
    if (this.currentNotch < this.minNotch) this.currentNotch = 1;
  }

  /** Arrêt net (contact avec le heurtoir, vitesse déjà quasi nulle). */
  stop(): void {
    this.currentSpeed = 0;
  }

  /**
   * Conduite automatique : cette vitesse (m/s) à la place de celle du cran, `null` pour rendre la
   * main (le train se range le long des passagers d'une gare).
   */
  drive(speed: number | null): void {
    this.driven = speed;
  }

  update(dt: number, limits: SpeedLimits): void {
    const wanted = this.driven ?? NOTCH_SPEED[this.currentNotch];
    const target = clamp(wanted, -limits.backward, limits.forward);
    const k = 1 - Math.exp(-dt / SPEED_TIME_CONSTANT);
    let v = this.currentSpeed + (target - this.currentSpeed) * k;
    if (Math.abs(target - v) < SNAP) v = target;
    this.currentSpeed = clamp(v, -limits.backward, limits.forward);
  }

  private up(): Notch {
    return Math.min(3, this.currentNotch + 1) as Notch;
  }

  /** B maintenu ralentit jusqu'à ARRÊT ; seul un nouvel appui enclenche le recul. */
  private down(phase: ActionPhase): Notch {
    if (phase === 'repeat' && this.currentNotch <= 0) return this.currentNotch;
    return Math.max(this.minNotch, this.currentNotch - 1) as Notch;
  }
}

/**
 * Rassemble les plafonds de plusieurs sources (heurtoir, manette perdue, vache…).
 * Sans allocation : une source peut repasser le même objet modifié à chaque pas.
 */
export class SpeedGovernor {
  private readonly sources = new Map<string, SpeedLimits>();
  private readonly combined = { forward: Infinity, backward: Infinity };

  set(source: string, limits: SpeedLimits): void {
    this.sources.set(source, limits);
    this.recompute();
  }

  clear(source: string): void {
    if (this.sources.delete(source)) this.recompute();
  }

  get limits(): SpeedLimits {
    return this.combined;
  }

  private recompute(): void {
    let forward = Infinity;
    let backward = Infinity;
    for (const l of this.sources.values()) {
      forward = Math.min(forward, l.forward);
      backward = Math.min(backward, l.backward);
    }
    this.combined.forward = forward;
    this.combined.backward = backward;
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
