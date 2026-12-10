import { Mesh, Vector3, type BufferGeometry, type PerspectiveCamera, type Scene } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { createEngineShed } from '../models/engineShed';
import { toyMaterials } from '../models/toyMaterials';
import type { Headlights } from '../sky/Headlights';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { Train } from '../train/Train';
import type { TrainView } from '../train/TrainView';
import { BufferStopView } from './BufferStopView';
import type { ChunkStreaming } from './ChunkStreaming';
import type { TrackStreaming } from './TrackStreaming';
import { HOME_AHEAD, HOME_APPROACH, HOME_STOP_GAP, HOME_STRAIGHT } from './homeLayout';
import { ZzzView } from './ZzzView';

/** Du nez de la loco arrêtée au tampon du heurtoir (m). */
const BUFFER_PAD_GAP = 0.1;
/** Freinage doux jusqu'à la remise (m/s²) et tolérance d'arrêt (m). */
const HOME_DECEL = 0.9;
const HOME_ARRIVED = 1.2;
/** La caméra rejoint la vue « bonne nuit » en ce temps (s). */
const GOODNIGHT_SECONDS = 2.5;

/** Ce que la remise lit du monde (le train et sa vue changent à chaque recomposition). */
export interface HomeShedSource {
  readonly scene: Scene;
  readonly origin: FloatingOrigin;
  readonly path: TrackPath;
  readonly headlights: Headlights;
  camera(): PerspectiveCamera;
  /** La voie en flux (coupée pour finir à la remise) et le paysage (refait autour d'elle). */
  track(): TrackStreaming;
  chunks(): ChunkStreaming;
  /** Rechargé verrouillé : le train est posé, arrêté, l'avant en `frontS`. */
  placeTrain(frontS: number): void;
  train(): Train;
  trainView(): TrainView;
}

/**
 * Fin de session (GDD §10.3) : la remise où le petit train va dormir, son arrêt dessous, la loco
 * qui s'endort avec ses « Z », et la vue « bonne nuit ».
 */
export class HomeShed {
  private home: {
    readonly mesh: Mesh;
    readonly stopS: number;
    readonly x: number;
    readonly z: number;
  } | null = null;
  private shedGeometry: BufferGeometry | null = null;
  private buffer: BufferStopView | null = null;
  private readonly bufferPose = newPose();
  private bufferY = 0;
  readonly zzz = new ZzzView();
  private sleeping = false;
  /** Vue « bonne nuit » : 0 (poursuite) à 1 (devant la loco endormie). */
  private goodnight = 0;
  private readonly goodnightPos = new Vector3();
  private readonly goodnightTarget = new Vector3();
  private readonly pose = newPose();
  private readonly tmp = new Vector3();

  constructor(private readonly src: HomeShedSource) {}

  /** Poids de la vue « bonne nuit » (0 : la caméra suit la vue choisie). */
  get viewWeight(): number {
    return this.goodnight;
  }

  /**
   * La remise se dresse sur la voie, loin devant (après toute pièce spéciale ou gare), et le
   * train ralentit pour s'arrêter dessous. `underTrain` : rechargé verrouillé, elle est déjà là,
   * le train arrêté dessous.
   */
  goHome(underTrain = false): void {
    if (this.home) return;
    const { path, origin } = this.src;
    const front = this.src.train().frontS;
    // La voie finit par une droite (addendum 0.1.1, B5) : la remise s'aligne sur sa tangente.
    const minS = front + (underTrain ? 2 : HOME_AHEAD);
    const lineS = this.src.track().terminate(minS, HOME_STRAIGHT);
    this.src.chunks().trackCut(path.sample(lineS, this.pose).x);
    const stopS = lineS + HOME_STRAIGHT - HOME_STOP_GAP;
    if (underTrain) this.src.placeTrain(stopS);
    const s = lineS + HOME_APPROACH;
    path.sample(s, this.pose);
    const y = path.heightAt(s);
    this.shedGeometry ??= createEngineShed();
    const wood = toyMaterials().paintedWood;
    const mesh = new Mesh(this.shedGeometry, wood);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.rotation.y = this.pose.heading;
    const home = { mesh, stopS, x: this.pose.x, z: this.pose.z };
    mesh.position.set(origin.toRenderX(home.x), y, origin.toRenderZ(home.z));
    // Heurtoir intérieur, au bout de la voie : son tampon attend le nez de la loco.
    this.buffer ??= new BufferStopView(wood, origin);
    path.sample(stopS + BUFFER_PAD_GAP, this.bufferPose);
    this.bufferPose.heading += Math.PI;
    this.bufferY = y;
    this.buffer.update(0, this.bufferPose, y);
    this.src.scene.add(mesh, this.buffer.group);
    this.home = home;
  }

  /** Pas logique : à l'approche de la remise, on ralentit pour s'arrêter sous le toit. */
  fixedUpdate(): void {
    if (!this.home) return;
    const train = this.src.train();
    const room = Math.max(0, this.home.stopS - train.frontS);
    train.governor.set('dodo', {
      forward: Math.sqrt(2 * HOME_DECEL * room),
      backward: Infinity,
    });
  }

  /** Le train est arrêté sous le toit de la remise. */
  get stopped(): boolean {
    const home = this.home;
    if (!home) return false;
    const train = this.src.train();
    return Math.abs(train.speedController.speed) < 0.05 && home.stopS - train.frontS < HOME_ARRIVED;
  }

  /** La loco ferme les yeux et des « Z » s'élèvent (ou elle se réveille). */
  sleep(on: boolean): void {
    this.sleeping = on;
    this.src.headlights.sleep(on);
    this.src.trainView().setSleeping(on);
    this.zzz.setActive(on);
  }

  /** Nouvelle session : la remise disparaît, le train se réveille et peut repartir. */
  leave(): void {
    if (this.home) {
      this.src.scene.remove(this.home.mesh);
      if (this.buffer) this.src.scene.remove(this.buffer.group);
      // La voie repart du bout de la remise, et le paysage devant est refait autour d'elle.
      const { path } = this.src;
      const train = this.src.train();
      const fromX = path.sample(path.endS, this.pose).x;
      this.src.track().resume();
      this.src.track().stream(train.frontS, train.tailS);
      this.src.chunks().trackResumed(fromX);
    }
    this.home = null;
    this.src.train().governor.clear('dodo');
    this.sleep(false);
  }

  /**
   * Vue « bonne nuit » : la caméra glisse en 2,5 s, en passant au-dessus du toit, devant la
   * loco endormie (de trois quarts) ; les « Z » montent devant son nez.
   */
  updateView(dt: number, rigTarget: { x: number; y: number; z: number }): void {
    this.goodnight = this.sleeping
      ? Math.min(1, this.goodnight + dt / GOODNIGHT_SECONDS)
      : Math.max(0, this.goodnight - dt);
    if (this.goodnight <= 0) return;
    const view = this.src.trainView();
    const camera = this.src.camera();
    const { origin } = this.src;
    const front = view.locoLength / 2;
    if (this.sleeping) {
      this.zzz.update(dt, view.locoPoint(front + 0.4, 2.3, 0, this.tmp));
    }
    const w = this.goodnight * this.goodnight * (3 - 2 * this.goodnight);
    const pos = view.locoPoint(front + 7.5, 2.4, -3.6, this.goodnightPos);
    pos.y += Math.sin(Math.PI * w) * 5;
    const target = view.locoPoint(front - 0.4, 1.5, 0, this.goodnightTarget);
    camera.position.lerp(pos, w);
    this.tmp.set(origin.toRenderX(rigTarget.x), rigTarget.y, origin.toRenderZ(rigTarget.z));
    camera.lookAt(this.tmp.lerp(target, w));
  }

  /** Floating origin : la remise reste à sa place dans le monde. */
  onOriginShift(): void {
    if (!this.home) return;
    this.home.mesh.position.x = this.src.origin.toRenderX(this.home.x);
    this.home.mesh.position.z = this.src.origin.toRenderZ(this.home.z);
    this.buffer?.update(0, this.bufferPose, this.bufferY);
  }

  dispose(): void {
    this.zzz.dispose();
    this.buffer?.dispose();
    this.shedGeometry?.dispose();
  }
}
