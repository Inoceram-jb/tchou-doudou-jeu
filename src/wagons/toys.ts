import { BOING, boingScale } from '../copilot/touchFx';
import type { Segment } from '../track/segments';

/**
 * Ce que les wagons apprennent d'une gare (addendum 0.3 §9) : le train s'y arrête (le premier
 * passager monte) ou la passe sans s'arrêter (les passagers font coucou).
 */
export interface StationNews {
  readonly type: 'stop' | 'pass';
  readonly seg: Segment;
  /** Côté du quai : +1 à gauche de la voie, −1 à droite. */
  readonly side: 1 | -1;
}

/** Les gares, vues des wagons (`EduStations`). */
export interface WagonStations {
  /** Les nouvelles du dernier pas logique. */
  readonly news: readonly StationNews[];
  /** Les voyageurs du quai sautent de joie. */
  cheer(seg: Segment): void;
}

/** Une fois par gare : pour l'arrêt, et pour le passage sans arrêt. */
export class StationOnce {
  private readonly seen = { stop: new WeakSet<Segment>(), pass: new WeakSet<Segment>() };

  /** Vrai la première fois que cette nouvelle arrive pour cette gare. */
  first(news: StationNews): boolean {
    const seen = this.seen[news.type];
    if (seen.has(news.seg)) return false;
    seen.add(news.seg);
    return true;
  }
}

/**
 * Vol d'un ballon lâché par le wagon de jouets : vitesse de montée (m/s ; à 1,5, ils sortaient
 * de la vue de la gare en 2 s), dérive vers le quai (m/s), temps de freinage de la vitesse du
 * train (s), balancement (m, Hz), durée de vie et fin où il rapetisse (s).
 */
export const BALLOON_FLIGHT = {
  rise: 1.1,
  drift: 0.5,
  drag: 1.2,
  sway: 0.35,
  swayHz: 0.6,
  life: 10,
  shrink: 0.8,
} as const;

export interface BalloonPose {
  /** Le long de la voie, vers l'avant du train (m). */
  along: number;
  /** Vers le quai (m). */
  side: number;
  up: number;
  scale: number;
}

/**
 * Le ballon `t` secondes après son lâcher, depuis son point de départ : il monte, se balance,
 * dérive vers le quai, et garde la vitesse du train (`speed`, m/s) en la perdant peu à peu.
 * `phase` décale le balancement d'un ballon à l'autre. Écrit dans `out`.
 */
export function balloonFlight(
  t: number,
  speed: number,
  phase: number,
  out: BalloonPose,
): BalloonPose {
  const f = BALLOON_FLIGHT;
  const swing = (k: number): number => Math.sin(2 * Math.PI * f.swayHz * k + phase);
  out.along = speed * f.drag * (1 - Math.exp(-t / f.drag));
  out.side = f.drift * t + f.sway * (swing(t) - swing(0));
  out.up = f.rise * t;
  out.scale = Math.min(1, Math.max(0, (f.life - t) / f.shrink));
  return out;
}

/**
 * Un ballon du wagon après son envol (19 novembre 2026) : le wagon reste sans lui `wait` s,
 * puis il regonfle en `grow` s et fait boing.
 */
export const BALLOON_REFILL = { wait: 4, grow: 0.7 } as const;
/** Temps après l'envol où le ballon est de nouveau sur son wagon, prêt à repartir (s). */
export const BALLOON_REFILLED = BALLOON_REFILL.wait + BALLOON_REFILL.grow + BOING.seconds;

/**
 * Échelle d'un ballon du wagon `t` secondes après son envol : rien, puis il regonfle, puis le
 * rebond de `boingScale` (l'horizontale compense à moitié). Écrit dans `out`.
 */
export function refillScale(t: number, out: { xz: number; y: number }): { xz: number; y: number } {
  const { wait, grow } = BALLOON_REFILL;
  if (t >= BALLOON_REFILLED) {
    out.xz = 1;
    out.y = 1;
  } else if (t < wait) {
    out.xz = 0;
    out.y = 0;
  } else if (t < wait + grow) {
    const k = 1 - (t - wait) / grow;
    out.xz = 1 - k * k;
    out.y = out.xz;
  } else {
    out.y = boingScale(t - wait - grow);
    out.xz = 1 - (out.y - 1) / 2;
  }
  return out;
}

/** Les ballons des wagons d'un train : chacun sur son wagon, envolé, ou qui regonfle. */
export class BalloonRack {
  /** Temps depuis l'envol de chaque ballon (s) ; `BALLOON_REFILLED` : sur son wagon. */
  private readonly since: number[];

  /** `owners` : le véhicule de chaque ballon. */
  constructor(private readonly owners: readonly number[]) {
    this.since = owners.map(() => BALLOON_REFILLED);
  }

  /** Jusqu'à `count` ballons présents sur le wagon `vehicle` s'envolent : leurs rangs. */
  take(vehicle: number, count: number): number[] {
    const taken: number[] = [];
    for (let i = 0; i < this.owners.length && taken.length < count; i++) {
      if (this.owners[i] !== vehicle || (this.since[i] as number) < BALLOON_REFILLED) continue;
      this.since[i] = 0;
      taken.push(i);
    }
    return taken;
  }

  tick(dt: number): void {
    for (let i = 0; i < this.since.length; i++) {
      this.since[i] = Math.min((this.since[i] as number) + dt, BALLOON_REFILLED);
    }
  }

  /** Échelle du ballon `i` (voir `refillScale`), écrite dans `out`. */
  scale(i: number, out: { xz: number; y: number }): { xz: number; y: number } {
    return refillScale(this.since[i] as number, out);
  }
}
