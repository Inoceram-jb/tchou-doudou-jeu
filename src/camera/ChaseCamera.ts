import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

/** Réglages de la caméra de poursuite (GDD §7, vue 1). */
export const CHASE = {
  /** Distance derrière la loco, mesurée le long de la voie (la caméra suit les courbes). */
  back: 14,
  height: 8.5,
  /** Le regard vise la voie devant : la caméra anticipe les courbes. */
  lookAhead: 14,
  lookHeight: 0.8,
  positionTau: 0.35,
  targetTau: 0.2,
  /** Durée du passage à l'autre bout du convoi en marche arrière. */
  flipSeconds: 1.2,
  /** GDD §7 : pendant un aiguillage, la caméra s'élève pour montrer les deux branches. */
  raiseHeight: 5,
  raiseBack: 3,
  raiseLookAhead: 10,
  raiseTau: 0.7,
} as const;

/**
 * Caméra de poursuite, en coordonnées absolues : derrière et au-dessus du train, amortie,
 * regard anticipé sur la voie. En marche arrière, elle glisse en douceur jusqu'à l'autre
 * bout du convoi pour regarder dans le sens du mouvement.
 */
export class ChaseCamera {
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  private flip = 0;
  private raise = 0;
  private initialized = false;
  private readonly eye: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly look: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly pose = newPose();

  reset(): void {
    this.initialized = false;
  }

  update(
    dt: number,
    path: TrackPath,
    frontS: number,
    tailS: number,
    reversing: boolean,
    raised = false,
  ): void {
    // flip : 0 = vue de marche avant, 1 = vue de marche arrière.
    this.flip = clamp01(this.flip + ((reversing ? 1 : -1) * dt) / CHASE.flipSeconds);
    const t = smoothstep(this.flip);
    this.raise += ((raised ? 1 : 0) - this.raise) * (1 - Math.exp(-dt / CHASE.raiseTau));
    const back = CHASE.back + CHASE.raiseBack * this.raise;
    const ahead = CHASE.lookAhead + CHASE.raiseLookAhead * this.raise;

    // Poses désirées en marche avant (f) et arrière (r), mélangées par t.
    this.blendOnPath(path, frontS - back, tailS + back, t, this.eye);
    this.blendOnPath(path, frontS + ahead, tailS - ahead, t, this.look);
    this.eye.y += CHASE.height + CHASE.raiseHeight * this.raise;
    this.look.y += CHASE.lookHeight;

    if (!this.initialized) {
      copy(this.position, this.eye);
      copy(this.target, this.look);
      this.initialized = true;
      return;
    }
    approach(this.position, this.eye, 1 - Math.exp(-dt / CHASE.positionTau));
    approach(this.target, this.look, 1 - Math.exp(-dt / CHASE.targetTau));
  }

  private blendOnPath(path: TrackPath, sForward: number, sReverse: number, t: number, out: Vec3) {
    path.sample(sForward, this.pose);
    const fx = this.pose.x;
    const fz = this.pose.z;
    const fy = path.heightAt(sForward);
    path.sample(sReverse, this.pose);
    out.x = fx + (this.pose.x - fx) * t;
    out.z = fz + (this.pose.z - fz) * t;
    out.y = fy + (path.heightAt(sReverse) - fy) * t;
  }
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const smoothstep = (t: number): number => t * t * (3 - 2 * t);

function copy(out: Vec3, v: Vec3): void {
  out.x = v.x;
  out.y = v.y;
  out.z = v.z;
}

function approach(out: Vec3, goal: Vec3, k: number): void {
  out.x += (goal.x - out.x) * k;
  out.y += (goal.y - out.y) * k;
  out.z += (goal.z - out.z) * k;
}
