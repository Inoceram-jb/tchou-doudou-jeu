import { createRng } from '../core/Rng';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { VehiclePose } from '../train/Consist';
import { ChaseCamera, type Vec3 } from './ChaseCamera';
import { CinematicDirector, type ShotKind } from './CinematicDirector';

/**
 * Y fait défiler les vues dans cet ordre (GDD §7, addendum 0.2 CAM4) : poursuite, latérale
 * gauche, latérale droite (`diorama`, nom gardé pour `?view=` et la référence visuelle), cabine,
 * ciel, cinématique.
 */
export const CAMERA_MODES = ['chase', 'dioramaLeft', 'diorama', 'cab', 'sky', 'cinematic'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];

/** Transition animée entre deux vues (GDD §7 : 0,6 s, jamais de coupe sèche). */
export const TRANSITION_SECONDS = 0.6;

/**
 * Latérales à 48° (42° avant CAM1) : avec 20° de plongée, une ouverture plus étroite met
 * l'horizon au ras du bord haut, et l'avion à banderole (8 m au-dessus du sol) n'y a plus place.
 */
const SIDE_FOV = 48;

/** Réglages des vues (mètres, secondes, degrés). */
export const RIG = {
  fov: {
    chase: 55,
    dioramaLeft: SIDE_FOV,
    diorama: SIDE_FOV,
    cab: 68,
    sky: 50,
    cinematic: 45,
  } as Record<CameraMode, number>,
  /**
   * Latérales (addendum 0.2 CAM1, CAM2) : d'un côté ou de l'autre, cadrées un peu derrière la
   * loco, avec une plongée d'au moins 20° (atan((8,6 − 1,2) / 20) ≈ 20,3°) pour voir le dessus
   * du train.
   */
  dioramaSide: 20,
  dioramaHeight: 8.6,
  dioramaBehind: 7,
  dioramaTau: 0.5,
  /** Cabine : regard sur la voie devant, très légères secousses. */
  cabLookAhead: 25,
  cabLookHeight: 1.6,
  cabShake: 0.02,
  /**
   * Ciel (addendum 1.0.2 : oblique, plus de plongée verticale) : comme un drone, haut et derrière
   * le dernier véhicule dans le sens du mouvement, regard à ≈ 18° sous l'horizontale
   * (atan(20 / 64)) ; avec 50° d'ouverture, l'horizon reste dans le haut de l'image et la queue
   * au-dessus du bord bas (à 25 m, sous 39°), quelle que soit la longueur du train.
   */
  skyHeight: 20,
  skyBack: 25,
  /** Distance au sol, le long de la voie, de l'œil au point regardé. */
  skyLook: 64,
  skyTau: 0.6,
  /** Pendant un aiguillage : élévation (et recul) de chaque vue (les deux latérales ensemble). */
  raise: { diorama: [4, 5], cab: [2, 3], sky: [6, 6] } as Record<
    'diorama' | 'cab' | 'sky',
    readonly [number, number]
  >,
  raiseTau: 0.7,
  /** Jamais sous le terrain (ni dans une colline) : altitude minimale au-dessus du sol. */
  minClearance: 1.2,
} as const;

export interface CamPose {
  readonly position: Vec3;
  readonly target: Vec3;
  fov: number;
}

export interface RigInput {
  readonly dt: number;
  readonly path: TrackPath;
  readonly frontS: number;
  readonly tailS: number;
  readonly reversing: boolean;
  /** Un aiguillage approche : la caméra s'élève pour montrer les deux branches. */
  readonly raised: boolean;
  /** Pose de la loco (rendu interpolé). */
  readonly loco: VehiclePose;
  /** Place du conducteur dans le repère de la loco : [x, hauteur au-dessus de la voie]. */
  readonly cab: readonly [number, number];
  /** Hauteur du sol (absolue) en (x, z). */
  readonly groundAt: (x: number, z: number) => number;
}

const newCamPose = (fov: number): CamPose => ({
  position: { x: 0, y: 0, z: 0 },
  target: { x: 0, y: 0, z: 0 },
  fov,
});

/**
 * Les caméras (GDD §7, addendum 0.2 §5) et leurs transitions. Chaque vue calcule sa pose à
 * chaque image (amortissements toujours à jour) ; pendant une transition, la vue affichée est un
 * mélange ease-in-out de la précédente et de la nouvelle. La cinématique ne tourne que montrée
 * (ou quittée) : son réalisateur coupe franchement d'un plan à l'autre. Logique pure, en
 * coordonnées absolues.
 */
export class CameraRig {
  readonly output: CamPose = newCamPose(RIG.fov.chase);
  private current: CameraMode = 'chase';
  private from: CamPose | null = null;
  private fromMode: CameraMode | null = null;
  private progress = 1;
  private raise = 0;
  private initialized = false;
  private readonly chase = new ChaseCamera();
  private readonly poses: Record<CameraMode, CamPose> = {
    chase: newCamPose(RIG.fov.chase),
    dioramaLeft: newCamPose(RIG.fov.dioramaLeft),
    diorama: newCamPose(RIG.fov.diorama),
    cab: newCamPose(RIG.fov.cab),
    sky: newCamPose(RIG.fov.sky),
    cinematic: newCamPose(RIG.fov.cinematic),
  };
  private readonly snapshot: CamPose = newCamPose(RIG.fov.chase);
  private readonly p = newPose();
  private readonly goalEye: Vec3 = { x: 0, y: 0, z: 0 };
  private readonly goalLook: Vec3 = { x: 0, y: 0, z: 0 };

  constructor(
    /** Le monde lui donne le sous-flux `cinematic` et la ligne de vue du décor. */
    private readonly director = new CinematicDirector(createRng(0).fork('cinematic')),
  ) {}

  get mode(): CameraMode {
    return this.current;
  }

  /** Plan de la cinématique (debug, e2e). */
  get shot(): ShotKind {
    return this.director.shot;
  }

  get transitioning(): boolean {
    return this.progress < 1;
  }

  /** Avancement de la transition en cours (1 = terminée). */
  get transitionProgress(): number {
    return this.progress;
  }

  fovOf(mode: CameraMode): number {
    return RIG.fov[mode];
  }

  /** Bouton Y : vue suivante. */
  cycle(): CameraMode {
    const i = CAMERA_MODES.indexOf(this.current);
    return this.select(CAMERA_MODES[(i + 1) % CAMERA_MODES.length] as CameraMode);
  }

  /**
   * Va à la vue `mode` avec la transition (Y, veille). En pleine transition, repart de la vue
   * affichée ; déjà sur cette vue, rien ne change.
   */
  select(mode: CameraMode): CameraMode {
    if (mode === this.current && !this.transitioning) return mode;
    if (this.transitioning) {
      copyPose(this.snapshot, this.output);
      this.from = this.snapshot;
      this.fromMode = null;
    } else {
      this.from = null;
      this.fromMode = this.current;
    }
    this.current = mode;
    this.progress = 0;
    if (mode === 'cinematic') this.director.restart();
    return mode;
  }

  /** Affiche une vue tout de suite, sans transition ni amortissement (`?view=`, captures). */
  show(mode: CameraMode): void {
    this.current = mode;
    this.from = null;
    this.fromMode = null;
    this.progress = 1;
    if (mode === 'cinematic') this.director.restart();
    this.reset();
  }

  /** Repart sans amortissement (ex. sortie du dépôt). */
  reset(): void {
    this.initialized = false;
    this.chase.reset();
  }

  update(input: RigInput): void {
    const first = !this.initialized;
    this.raise += ((input.raised ? 1 : 0) - this.raise) * (1 - Math.exp(-input.dt / RIG.raiseTau));
    this.updateChase(input);
    this.updateDiorama(input, first, -1, this.poses.dioramaLeft);
    this.updateDiorama(input, first, 1, this.poses.diorama);
    this.updateCab(input);
    this.updateSky(input, first);
    if (this.current === 'cinematic' || this.fromMode === 'cinematic') {
      this.director.update(input);
      copyVec(this.poses.cinematic.position, this.director.position);
      copyVec(this.poses.cinematic.target, this.director.target);
    }
    this.initialized = true;

    this.progress = Math.min(1, this.progress + input.dt / TRANSITION_SECONDS);
    const to = this.poses[this.current];
    const from = this.from ?? (this.fromMode ? this.poses[this.fromMode] : to);
    const e = smoothstep(this.progress);
    lerpVec(this.output.position, from.position, to.position, e);
    lerpVec(this.output.target, from.target, to.target, e);
    this.output.fov = from.fov + (to.fov - from.fov) * e;
    if (this.progress >= 1) {
      this.from = null;
      this.fromMode = null;
    }

    const floor = input.groundAt(this.output.position.x, this.output.position.z) + RIG.minClearance;
    if (this.output.position.y < floor) this.output.position.y = floor;
  }

  private updateChase(input: RigInput): void {
    this.chase.update(
      input.dt,
      input.path,
      input.frontS,
      input.tailS,
      input.reversing,
      input.raised,
    );
    const pose = this.poses.chase;
    copyVec(pose.position, this.chase.position);
    copyVec(pose.target, this.chase.target);
  }

  /**
   * Latérale : côté droit du sens de marche (`side` = 1, le train défile de gauche à droite)
   * ou côté gauche (`side` = −1, de droite à gauche).
   */
  private updateDiorama(input: RigInput, first: boolean, side: 1 | -1, pose: CamPose): void {
    const s = input.frontS - RIG.dioramaBehind;
    input.path.sample(s, this.p);
    const y = input.path.heightAt(s);
    const [up, out] = RIG.raise.diorama;
    const offset = side * (RIG.dioramaSide + out * this.raise);
    // Droite = (sin θ, cos θ) dans (x, z).
    this.goalEye.x = this.p.x + Math.sin(this.p.heading) * offset;
    this.goalEye.z = this.p.z + Math.cos(this.p.heading) * offset;
    this.goalEye.y = y + RIG.dioramaHeight + up * this.raise;
    this.goalLook.x = this.p.x;
    this.goalLook.z = this.p.z;
    this.goalLook.y = y + 1.2;
    this.follow(pose, first ? 0 : RIG.dioramaTau, input.dt);
  }

  /** Cabine : à la place du conducteur, solidaire de la loco, regard sur la voie devant. */
  private updateCab(input: RigInput): void {
    const { loco, cab } = input;
    const [up, back] = RIG.raise.cab;
    const along = cab[0] - back * this.raise;
    const cos = Math.cos(loco.heading);
    const sin = Math.sin(loco.heading);
    const pose = this.poses.cab;
    pose.position.x = loco.x + cos * along;
    pose.position.z = loco.z - sin * along;
    pose.position.y =
      loco.y + cab[1] + up * this.raise + RIG.cabShake * Math.sin(input.frontS * 2.3);
    const s = input.frontS + RIG.cabLookAhead;
    input.path.sample(s, this.p);
    pose.target.x = this.p.x;
    pose.target.z = this.p.z;
    pose.target.y = input.path.heightAt(s) + RIG.cabLookHeight;
  }

  /** Ciel : haut, derrière le dernier véhicule, le regard vers l'avant et l'horizon. */
  private updateSky(input: RigInput, first: boolean): void {
    const dir = input.reversing ? -1 : 1;
    const rear = input.reversing ? input.frontS : input.tailS;
    const [up, back] = RIG.raise.sky;
    const eyeS = rear - dir * (RIG.skyBack + back * this.raise);
    input.path.sample(eyeS, this.p);
    this.goalEye.x = this.p.x;
    this.goalEye.z = this.p.z;
    this.goalEye.y = input.path.heightAt(eyeS) + RIG.skyHeight + up * this.raise;
    const lookS = eyeS + dir * RIG.skyLook;
    input.path.sample(lookS, this.p);
    this.goalLook.x = this.p.x;
    this.goalLook.z = this.p.z;
    this.goalLook.y = input.path.heightAt(lookS);
    this.follow(this.poses.sky, first ? 0 : RIG.skyTau, input.dt);
  }

  /** Rapproche la pose de son but (`goalEye`, `goalLook`) avec la constante de temps `tau`. */
  private follow(pose: CamPose, tau: number, dt: number): void {
    const k = tau <= 0 ? 1 : 1 - Math.exp(-dt / tau);
    lerpVec(pose.position, pose.position, this.goalEye, k);
    lerpVec(pose.target, pose.target, this.goalLook, k);
  }
}

const smoothstep = (t: number): number => t * t * (3 - 2 * t);

function lerpVec(out: Vec3, a: Vec3, b: Vec3, t: number): void {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.z = a.z + (b.z - a.z) * t;
}

function copyVec(out: Vec3, v: Vec3): void {
  out.x = v.x;
  out.y = v.y;
  out.z = v.z;
}

function copyPose(out: CamPose, p: CamPose): void {
  copyVec(out.position, p.position);
  copyVec(out.target, p.target);
  out.fov = p.fov;
}
