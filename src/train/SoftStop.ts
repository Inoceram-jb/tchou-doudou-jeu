import type { SpeedLimits } from './SpeedController';

/** Décélération de l'arrêt doux (m/s²). */
export const SOFT_STOP_DECEL = 1.5;

/**
 * Plafond de vitesse qui descend doucement jusqu'à 0 (ex. manette J1 perdue, GDD §3.4) :
 * le train ralentit sans à-coup, et repart dès que la limite est levée.
 */
export class SoftStop {
  private readonly current = { forward: Infinity, backward: Infinity };
  private active = false;

  get limits(): SpeedLimits {
    return this.current;
  }

  get engaged(): boolean {
    return this.active;
  }

  engage(currentSpeedAbs: number): void {
    if (this.active) return;
    this.active = true;
    this.current.forward = currentSpeedAbs;
    this.current.backward = currentSpeedAbs;
  }

  update(dt: number): void {
    if (!this.active) return;
    const v = Math.max(0, this.current.forward - SOFT_STOP_DECEL * dt);
    this.current.forward = v;
    this.current.backward = v;
  }

  release(): void {
    this.active = false;
    this.current.forward = Infinity;
    this.current.backward = Infinity;
  }
}
