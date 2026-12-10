import type { Rng } from '../core/Rng';
import { newPose } from '../track/segments';
import type { RigInput } from './CameraRig';
import type { Vec3 } from './ChaseCamera';

/** Les plans de la vue cinématique (addendum 0.2 CAM3) ; `junction` : plan relevé d'aiguillage. */
export const SHOT_KINDS = ['fixed', 'travelling', 'flyover', 'junction'] as const;
export type ShotKind = (typeof SHOT_KINDS)[number];

/** Réglages des plans (mètres, secondes, radians). */
export const CINEMATIC = {
  /** Coupe franche au bout de 6 à 10 s. */
  seconds: [6, 10],
  /** Fixe : posé loin devant, au bord de la voie ; le train passe devant. Essais avant repli. */
  fixed: { ahead: [40, 70], side: [6, 10], height: [2, 4], tries: 4 },
  /**
   * Travelling : à côté du train, un peu en avant, regard sur la loco. Moins de 4 m de côté :
   * rien n'est posé à moins de 6 m de la voie (clôtures : 4 à 5 m), la caméra n'entre dans rien.
   */
  travelling: { ahead: [3, 7], side: 3.5, height: [1.8, 2.8] },
  /** Survol : orbite lente autour de la loco, au-dessus des immeubles (≈ 15 m). */
  flyover: { radius: [25, 35], height: [20, 26], spin: 0.1 },
  /**
   * Aiguillage : haut, derrière la loco, regard loin devant sur les deux branches ; assez loin
   * derrière pour que la loco reste dans le cadre (≈ 15° sous l'axe, demi-ouverture 22,5°).
   */
  junction: { behind: 24, height: 15, ahead: 25 },
  /** Visée : hauteur au-dessus de la loco. */
  aim: 1.4,
  /** Garde-sol des plans (au-dessus du relief sous la caméra) ; survol : plus haut. */
  clearance: 1.5,
  flyClearance: 8,
  /** Ligne de vue : pas d'échantillonnage du relief, et les derniers mètres ignorés (talus). */
  sightStep: 2,
  sightEnd: 3,
} as const;

/** Le décor (arbres, maisons) coupe-t-il la vue de `eye` à `subject` ? Coordonnées absolues. */
export type SightBlocked = (eye: Vec3, subject: Vec3) => boolean;

type Range = readonly [number, number];

/**
 * Réalisateur de la vue cinématique (addendum 0.2 CAM3), logique pure : un mélange de plans
 * fixes, de travellings et de survols, coupés franchement toutes les 6 à 10 s, jamais deux fois
 * le même de suite ; plan relevé tant qu'un aiguillage approche. Tirages dans le sous-flux
 * `cinematic` ; un plan fixe dont la loco serait masquée (relief, décor) est refusé.
 */
export class CinematicDirector {
  readonly position: Vec3 = { x: 0, y: 0, z: 0 };
  readonly target: Vec3 = { x: 0, y: 0, z: 0 };
  private kind: ShotKind = 'junction';
  private elapsed = 0;
  private duration = 0;
  private fresh = true;
  private wasRaised = false;
  private side: 1 | -1 = 1;
  private ahead = 0;
  private height = 0;
  private radius = 0;
  private angle = 0;
  private spin = 1;
  private readonly eye: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly subject: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly p = newPose();

  constructor(
    private readonly rng: Rng,
    private readonly sightBlocked: SightBlocked = () => false,
  ) {}

  get shot(): ShotKind {
    return this.kind;
  }

  /** La prochaine image ouvre un nouveau plan (entrée dans la vue). */
  restart(): void {
    this.fresh = true;
  }

  update(input: RigInput): void {
    if (input.raised !== this.wasRaised) {
      this.wasRaised = input.raised;
      this.fresh = true;
    }
    this.elapsed += input.dt;
    if (this.fresh || this.elapsed >= this.duration) this.choose(input);
    this.frame(input);
  }

  private choose(input: RigInput): void {
    this.fresh = false;
    this.elapsed = 0;
    if (input.raised) {
      this.kind = 'junction';
      this.duration = Infinity;
      return;
    }
    this.duration = this.draw(CINEMATIC.seconds);
    const previous = this.kind;
    let next = this.pickOther(previous);
    if (next === 'fixed' && !this.placeFixed(input)) {
      next = previous === 'travelling' ? 'flyover' : 'travelling';
    }
    if (next === 'travelling') {
      this.side = this.rng.chance(0.5) ? 1 : -1;
      this.ahead = this.draw(CINEMATIC.travelling.ahead);
      this.height = this.draw(CINEMATIC.travelling.height);
    } else if (next === 'flyover') {
      this.radius = this.draw(CINEMATIC.flyover.radius);
      this.height = this.draw(CINEMATIC.flyover.height);
      this.angle = this.rng.range(0, Math.PI * 2);
      this.spin = this.rng.chance(0.5) ? 1 : -1;
    }
    this.kind = next;
  }

  /** Un des trois plans, autre que `previous`. */
  private pickOther(previous: ShotKind): ShotKind {
    const i = this.rng.int(0, previous === 'junction' ? 2 : 1);
    let n = 0;
    for (const kind of SHOT_KINDS) {
      if (kind === 'junction' || kind === previous) continue;
      if (n++ === i) return kind;
    }
    return 'travelling';
  }

  /** Cherche une place pour le plan fixe, d'où la loco reste visible ; faux si aucune. */
  private placeFixed(input: RigInput): boolean {
    const { path, groundAt } = input;
    const c = CINEMATIC.fixed;
    const dir = input.reversing ? -1 : 1;
    const from = input.reversing ? input.tailS : input.frontS;
    for (let i = 0; i < c.tries; i++) {
      const s = from + dir * this.draw(c.ahead);
      const side = (this.rng.chance(0.5) ? 1 : -1) * this.draw(c.side);
      const height = this.draw(c.height);
      path.sample(s, this.p);
      // Droite = (sin θ, cos θ) dans (x, z).
      this.eye.x = this.p.x + Math.sin(this.p.heading) * side;
      this.eye.z = this.p.z + Math.cos(this.p.heading) * side;
      this.eye.y = Math.max(
        path.heightAt(s) + height,
        groundAt(this.eye.x, this.eye.z) + CINEMATIC.clearance,
      );
      // Le train vu là où il passera devant, à mi-chemin, et là où il est.
      if (
        this.seesTrack(input, s) &&
        this.seesTrack(input, (s + from) / 2) &&
        this.sees(input, input.loco.x, input.loco.y, input.loco.z)
      ) {
        return true;
      }
    }
    return false;
  }

  /** La caméra (`eye`) voit-elle la voie à l'abscisse `s` (à hauteur de loco) ? */
  private seesTrack(input: RigInput, s: number): boolean {
    input.path.sample(s, this.p);
    return this.sees(input, this.p.x, input.path.heightAt(s), this.p.z);
  }

  /** Ligne de vue de `eye` vers (x, y + visée, z) : ni relief ni décor entre les deux. */
  private sees(input: RigInput, x: number, y: number, z: number): boolean {
    const s = this.subject;
    s.x = x;
    s.y = y + CINEMATIC.aim;
    s.z = z;
    const e = this.eye;
    const dx = s.x - e.x;
    const dy = s.y - e.y;
    const dz = s.z - e.z;
    const length = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil(length / CINEMATIC.sightStep));
    for (let i = 1; i < n; i++) {
      const t = i / n;
      if (length * (1 - t) < CINEMATIC.sightEnd) break;
      if (input.groundAt(e.x + dx * t, e.z + dz * t) > e.y + dy * t) return false;
    }
    return !this.sightBlocked(e, s);
  }

  /** Pose du plan en cours à cette image. */
  private frame(input: RigInput): void {
    const { loco, path, groundAt } = input;
    const pos = this.position;
    switch (this.kind) {
      case 'fixed':
        copy(pos, this.eye);
        break;
      case 'travelling': {
        const s = input.reversing ? input.tailS - this.ahead : input.frontS + this.ahead;
        path.sample(s, this.p);
        const side = this.side * CINEMATIC.travelling.side;
        pos.x = this.p.x + Math.sin(this.p.heading) * side;
        pos.z = this.p.z + Math.cos(this.p.heading) * side;
        pos.y = Math.max(
          path.heightAt(s) + this.height,
          groundAt(pos.x, pos.z) + CINEMATIC.clearance,
        );
        break;
      }
      case 'flyover':
        this.angle += this.spin * CINEMATIC.flyover.spin * input.dt;
        pos.x = loco.x + Math.cos(this.angle) * this.radius;
        pos.z = loco.z + Math.sin(this.angle) * this.radius;
        pos.y = Math.max(loco.y + this.height, groundAt(pos.x, pos.z) + CINEMATIC.flyClearance);
        break;
      case 'junction': {
        const j = CINEMATIC.junction;
        const dir = input.reversing ? -1 : 1;
        const front = input.reversing ? input.tailS : input.frontS;
        path.sample(front - dir * j.behind, this.p);
        pos.x = this.p.x;
        pos.z = this.p.z;
        pos.y = Math.max(
          path.heightAt(front - dir * j.behind) + j.height,
          groundAt(pos.x, pos.z) + CINEMATIC.flyClearance,
        );
        path.sample(front + dir * j.ahead, this.p);
        this.target.x = this.p.x;
        this.target.z = this.p.z;
        this.target.y = path.heightAt(front + dir * j.ahead);
        return;
      }
    }
    this.target.x = loco.x;
    this.target.y = loco.y + CINEMATIC.aim;
    this.target.z = loco.z;
  }

  private draw(range: Range): number {
    return this.rng.range(range[0], range[1]);
  }
}

function copy(out: Vec3, v: Vec3): void {
  out.x = v.x;
  out.y = v.y;
  out.z = v.z;
}
