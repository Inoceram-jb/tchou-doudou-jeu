import {
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { createDroplet } from '../models/wagonProps';

/** Gouttes en vol au plus (plusieurs citernes à la fois) ; les plus anciennes cèdent la place. */
const DROPS = 192;
const GRAVITY = 9.8;
/** Une goutte qui n'a pas touché le sol au bout de ce temps disparaît quand même (s). */
const MAX_AGE = 1.5;

const m = new Matrix4();
const q = new Quaternion();
const pos = new Vector3();
const ONE = new Vector3(1, 1, 1);

/**
 * Le jet de la citerne (addendum 0.3 §9) : des gouttes lancées de chaque flanc, qui retombent
 * au bord de la voie ; un seul maillage instancié (1 draw call, sans ombre). Positions absolues,
 * intégrées à chaque image (le temps du rendu), écrites en coordonnées de rendu.
 */
export class SprayView {
  readonly mesh: InstancedMesh;
  private readonly p = new Float64Array(DROPS * 3);
  private readonly v = new Float64Array(DROPS * 3);
  private readonly floor = new Float64Array(DROPS);
  /** Âge de chaque goutte (s) ; `MAX_AGE` : case libre. */
  private readonly age = new Float64Array(DROPS).fill(MAX_AGE);
  private nextSlot = 0;

  constructor(
    private readonly origin: FloatingOrigin,
    material: Material,
  ) {
    this.mesh = new InstancedMesh(createDroplet(), material, DROPS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'wagonSpray';
  }

  /** Gouttes en vol (debug, e2e). */
  get count(): number {
    return this.mesh.count;
  }

  /** Une goutte en (x, y, z) absolus, de vitesse (vx, vy, vz) ; elle disparaît sous `floor`. */
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, floor: number): void {
    const i = this.nextSlot;
    this.nextSlot = (i + 1) % DROPS;
    const k = i * 3;
    this.p[k] = x;
    this.p[k + 1] = y;
    this.p[k + 2] = z;
    this.v[k] = vx;
    this.v[k + 1] = vy;
    this.v[k + 2] = vz;
    this.floor[i] = floor;
    this.age[i] = 0;
  }

  /** Une image : les gouttes avancent, tombent ; celles au sol disparaissent. */
  update(dt: number): void {
    const { p, v, age, floor } = this;
    let n = 0;
    for (let i = 0; i < DROPS; i++) {
      if ((age[i] as number) >= MAX_AGE) continue;
      const k = i * 3;
      v[k + 1] = (v[k + 1] as number) - GRAVITY * dt;
      for (let a = 0; a < 3; a++) p[k + a] = (p[k + a] as number) + (v[k + a] as number) * dt;
      age[i] = (age[i] as number) + dt;
      if ((p[k + 1] as number) < (floor[i] as number)) age[i] = MAX_AGE;
      if ((age[i] as number) >= MAX_AGE) continue;
      pos.set(
        this.origin.toRenderX(p[k] as number),
        p[k + 1] as number,
        this.origin.toRenderZ(p[k + 2] as number),
      );
      this.mesh.setMatrixAt(n++, m.compose(pos, q, ONE));
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n > 0) this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
