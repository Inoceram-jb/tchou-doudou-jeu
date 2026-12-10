import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import { HOP, hopHeight } from '../copilot/touchFx';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import { createToyCar } from '../models/eventProps';
import { PALETTE } from '../models/palette';
import type { Segment } from '../track/segments';
import { crossingCarSpots, type CarSpot } from './crossingCars';
import type { Course } from './featureCourses';

/** Plafond de voitures en attente (quelques passages à niveau vivants, deux voitures chacun). */
const MAX_CARS = 16;
/** Les roues posées sur la route (au-dessus du sol, comme le cortège). */
const ROAD_LIFT = 0.1;
const UP = new Vector3(0, 1, 0);

interface Waiting {
  readonly spots: readonly CarSpot[];
  /** Hauteur de la route sous chaque voiture (absolue). */
  readonly ys: readonly number[];
}

const m = new Matrix4();
const q = new Quaternion();
const pos = new Vector3();
const ONE = new Vector3(1, 1, 1);
const color = new Color();

/**
 * Les voitures qui attendent derrière les barrières des passages à niveau (addendum 0.3 §8) : un
 * seul maillage instancié pour toutes (1 draw call, sans ombre portée), chacune de sa couleur
 * (`dressedWood` : seule la carrosserie blanche prend la couleur d'instance). Placement
 * déterministe par pièce (`rng.fork(index)`) ; absentes du passage qu'occupe le cortège ;
 * elles sautillent quand elles klaxonnent.
 */
export class CrossingCarsView {
  readonly mesh: InstancedMesh;
  private readonly live = new Map<number, Waiting>();
  private hidden = -1;
  private honking = -1;
  private honkT: number = HOP.seconds;
  private dirty = true;

  constructor(
    private readonly rng: Rng,
    private readonly origin: FloatingOrigin,
    material: Material,
  ) {
    this.mesh = new InstancedMesh(createToyCar('#FFFFFF'), material, MAX_CARS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // Pas d'ombre portée : un second draw call (passe d'ombre) ; le budget du jalon en prévoit un.
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'crossingCars';
  }

  /** Voitures affichées (debug, e2e). */
  get count(): number {
    return this.mesh.count;
  }

  /** Une pièce entre dans la voie : un passage à niveau reçoit ses voitures, sur sa route. */
  add(seg: Segment, courses: readonly Course[], ground: (x: number, z: number) => number): void {
    if (seg.feature !== 'crossing' || this.live.has(seg.index)) return;
    const road = courses.find((c) => c.kind === 'road');
    if (!road) return;
    const spots = crossingCarSpots(road, this.rng.fork(String(seg.index)));
    this.live.set(seg.index, { spots, ys: spots.map((s) => ground(s.x, s.z) + ROAD_LIFT) });
    this.dirty = true;
  }

  remove(seg: Segment): void {
    if (this.live.delete(seg.index)) this.dirty = true;
  }

  /** Le cortège occupe ce passage à niveau (indice de la pièce) ; `null` : aucun. */
  hide(index: number | null): void {
    const i = index ?? -1;
    if (i === this.hidden) return;
    this.hidden = i;
    this.dirty = true;
  }

  /** Voitures qui attendent à ce passage à niveau (0 si le cortège l'occupe). */
  waitingAt(index: number): number {
    return index === this.hidden ? 0 : (this.live.get(index)?.spots.length ?? 0);
  }

  /** Elles klaxonnent : un petit saut (le son passe par le bus). */
  honk(index: number): void {
    this.honking = index;
    this.honkT = 0;
    this.dirty = true;
  }

  /** Une image : les matrices ne sont refaites qu'au besoin (pose, saut, changement d'origine). */
  update(dt: number): void {
    if (this.honkT < HOP.seconds) {
      this.honkT += dt;
      this.dirty = true;
    }
    if (!this.dirty) return;
    this.dirty = false;
    let n = 0;
    for (const [index, waiting] of this.live) {
      if (index === this.hidden) continue;
      const lift = index === this.honking ? hopHeight(this.honkT) : 0;
      for (let i = 0; i < waiting.spots.length && n < MAX_CARS; i++, n++) {
        const spot = waiting.spots[i] as CarSpot;
        const y = (waiting.ys[i] ?? 0) + lift;
        pos.set(this.origin.toRenderX(spot.x), y, this.origin.toRenderZ(spot.z));
        this.mesh.setMatrixAt(n, m.compose(pos, q.setFromAxisAngle(UP, spot.heading), ONE));
        this.mesh.setColorAt(n, color.set(PALETTE[spot.color]));
      }
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  onOriginShift(): void {
    this.dirty = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
