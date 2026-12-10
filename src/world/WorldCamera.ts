import { PerspectiveCamera, Vector3, type Material } from 'three';
import { CAMERA_MODES, CameraRig, type CameraMode, type RigInput } from '../camera/CameraRig';
import {
  CinematicDirector,
  SHOT_KINDS,
  type ShotKind,
  type SightBlocked,
} from '../camera/CinematicDirector';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import { createCabDashboard, type CabDashboard } from '../models/cabDashboard';
import type { SpeedController } from '../train/SpeedController';
import { CAMERA_FAR, CAMERA_NEAR } from './cameraPlanes';
import { STATION_VIEW } from './Station';

/** Ce que la caméra lit du monde. */
export interface WorldCameraSource {
  /** Vue de la gare en cours : œil et cible remplis, vrai pendant qu'elle dure. */
  stationView(eye: Vector3, look: Vector3): boolean;
  speed(): SpeedController;
  /** Cinématique : le décor masque-t-il la loco ? (plan fixe refusé) */
  readonly sightBlocked: SightBlocked;
}

type Point = { x: number; y: number; z: number };

/**
 * Caméra du monde : les vues du `CameraRig` (GDD §7, addendum 0.2 §5), le tableau de bord de
 * la cabine et la vue de la gare (retour de recette, prioritaire sur toutes les vues), en
 * coordonnées de rendu (floating origin).
 */
export class WorldCamera {
  readonly camera: PerspectiveCamera;
  private readonly rig: CameraRig;
  private readonly dashboard: CabDashboard;
  /** Vue de la gare : 0 (vue choisie) à 1 (de l'autre côté de la voie). */
  private stationWeight = 0;
  private dashboardShown = true;
  private readonly stationEye = new Vector3();
  private readonly stationLook = new Vector3();
  private readonly tmp = new Vector3();

  constructor(
    aspect: number,
    wood: Material,
    /** Sous-flux `cinematic` : les tirages de la vue cinématique. */
    rng: Rng,
    private readonly src: WorldCameraSource,
  ) {
    this.rig = new CameraRig(
      new CinematicDirector(rng, (eye, subject) => src.sightBlocked(eye, subject)),
    );
    this.camera = new PerspectiveCamera(55, aspect, CAMERA_NEAR, CAMERA_FAR);
    this.dashboard = createCabDashboard(wood);
    this.camera.add(this.dashboard.group);
  }

  get mode(): CameraMode {
    return this.rig.mode;
  }

  /** Debug et e2e : vue (rang dans `CAMERA_MODES`), plan de la cinématique, poids de la gare. */
  stats(): Record<string, number> {
    return {
      cameraMode: CAMERA_MODES.indexOf(this.rig.mode),
      cameraShot: SHOT_KINDS.indexOf(this.rig.shot),
      stationView: this.stationWeight,
    };
  }

  /** Plan de la cinématique (debug, e2e). */
  get shot(): ShotKind {
    return this.rig.shot;
  }

  /** Bouton Y : vue suivante (GDD §7). */
  cycle(): CameraMode {
    return this.rig.cycle();
  }

  /** Une vue précise, avec la transition (veille : cinématique, puis retour). */
  select(mode: CameraMode): CameraMode {
    return this.rig.select(mode);
  }

  /** Vue imposée tout de suite, sans transition (`?view=`, captures). */
  show(mode: CameraMode): void {
    this.rig.show(mode);
  }

  /** Caméra replacée sans amorti (sortie du dépôt). */
  reset(): void {
    this.rig.reset();
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  /** La vue choisie suit le train ; renvoie la cible du rig (coordonnées absolues). */
  follow(input: RigInput, origin: FloatingOrigin): Point {
    this.rig.update(input);
    const c = this.rig.output;
    const camera = this.camera;
    camera.position.set(
      origin.toRenderX(c.position.x),
      c.position.y,
      origin.toRenderZ(c.position.z),
    );
    camera.lookAt(origin.toRenderX(c.target.x), c.target.y, origin.toRenderZ(c.target.z));
    if (Math.abs(camera.fov - c.fov) > 1e-3) {
      camera.fov = c.fov;
      camera.updateProjectionMatrix();
    }
    return c.target;
  }

  /** Au doigt, le pupitre s'efface : le levier de l'écran le remplace (addendum 0.8 §1). */
  showDashboard(on: boolean): void {
    this.dashboardShown = on;
  }

  /**
   * Vue cabine : cadran de vitesse et levier du cran, une fois la transition presque finie ;
   * pas de cadran dans les vues de la gare et de la bonne nuit (`sleepView` : son poids).
   */
  updateDashboard(sleepView: number): void {
    const d = this.dashboard;
    d.group.visible =
      this.dashboardShown &&
      this.rig.mode === 'cab' &&
      this.rig.transitionProgress > 0.85 &&
      this.stationWeight === 0 &&
      sleepView === 0;
    if (!d.group.visible) return;
    const sc = this.src.speed();
    d.needle.rotation.z = 1.2 - (Math.abs(sc.speed) / 13) * 2.4;
    d.lever.rotation.x = -0.35 * sc.notch;
  }

  /**
   * Vue de la gare (retour de recette) : pendant que le train se range et que les voyageurs
   * montent, la caméra vient en 1 s de l'autre côté de la voie, puis rend la main à la vue choisie.
   */
  updateStationView(dt: number, rigTarget: Point, origin: FloatingOrigin): void {
    const busy = this.src.stationView(this.stationEye, this.stationLook);
    const step = dt / STATION_VIEW.seconds;
    this.stationWeight = busy
      ? Math.min(1, this.stationWeight + step)
      : Math.max(0, this.stationWeight - step);
    if (this.stationWeight <= 0) return;
    const camera = this.camera;
    const w = this.stationWeight * this.stationWeight * (3 - 2 * this.stationWeight);
    camera.position.lerp(this.stationEye, w);
    this.tmp.set(origin.toRenderX(rigTarget.x), rigTarget.y, origin.toRenderZ(rigTarget.z));
    camera.lookAt(this.tmp.lerp(this.stationLook, w));
    camera.fov += (STATION_VIEW.fov - camera.fov) * w;
    camera.updateProjectionMatrix();
  }

  dispose(): void {
    this.dashboard.dispose();
  }
}
