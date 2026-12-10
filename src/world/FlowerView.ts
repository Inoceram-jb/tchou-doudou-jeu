import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { PALETTE } from '../models/palette';
import { createFlower } from '../models/wagonProps';
import { FLOWER_CAPACITY, FLOWER_SETTLED, FlowerRing, flowerScale } from '../wagons/tank';

interface Flower {
  x: number;
  y: number;
  z: number;
  turn: number;
  /** Âge (s) ; négatif : les gouttes volent encore, elle n'est pas éclose. */
  age: number;
}

const UP = new Vector3(0, 1, 0);
const m = new Matrix4();
const q = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
const color = new Color();
const size = { xz: 0, y: 0 };

/**
 * Les fleurs qui poussent derrière la citerne (addendum 0.3 §9), ou les petites sucettes en
 * Bonbons (0.4) : un seul maillage instancié à nombre fixe (1 draw call, sans ombre portée), les
 * plus anciennes reprises. Chacune garde sa place absolue (revue en marche arrière) ; seules
 * celles qui poussent sont redessinées, toutes au changement d'origine.
 */
export class FlowerView {
  readonly mesh: InstancedMesh;
  private readonly ring = new FlowerRing(FLOWER_CAPACITY);
  private readonly flowers: Flower[] = [];
  private dirty = false;

  constructor(
    private readonly origin: FloatingOrigin,
    /** `dressedWood` : la couleur d'instance ne teint que les pétales (blancs). */
    material: Material,
    geometry: BufferGeometry = createFlower(),
  ) {
    this.mesh = new InstancedMesh(geometry, material, FLOWER_CAPACITY);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    // La couleur d'instance existe dès le départ : pas de nouveau shader à la première fleur.
    for (let i = 0; i < FLOWER_CAPACITY; i++) {
      this.mesh.setColorAt(i, color.set(PALETTE.white));
      this.flowers.push({ x: 0, y: 0, z: 0, turn: 0, age: FLOWER_SETTLED });
    }
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'wagonFlowers';
  }

  /** Fleurs en terre. */
  get count(): number {
    return this.ring.count;
  }

  /** Fleurs plantées depuis le début (e2e). */
  get planted(): number {
    return this.ring.total;
  }

  /** Une fleur en (x, y, z) absolus, qui éclot dans `delay` secondes (le vol des gouttes). */
  plant(
    x: number,
    y: number,
    z: number,
    petals: keyof typeof PALETTE,
    turn: number,
    delay: number,
  ): void {
    const i = this.ring.next();
    const f = this.flowers[i] as Flower;
    f.x = x;
    f.y = y;
    f.z = z;
    f.turn = turn;
    f.age = -delay;
    this.mesh.setColorAt(i, color.set(PALETTE[petals]));
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.count = this.ring.count;
    this.mesh.visible = true;
    this.write(i, f);
  }

  /** Une image : celles qui poussent, ou toutes après un changement d'origine. */
  update(dt: number): void {
    let wrote = false;
    for (let i = 0; i < this.ring.count; i++) {
      const f = this.flowers[i] as Flower;
      if (f.age < FLOWER_SETTLED) {
        f.age += dt;
        this.write(i, f);
        wrote = true;
      } else if (this.dirty) {
        this.write(i, f);
        wrote = true;
      }
    }
    this.dirty = false;
    if (wrote) this.mesh.instanceMatrix.needsUpdate = true;
  }

  onOriginShift(): void {
    this.dirty = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }

  private write(i: number, f: Flower): void {
    flowerScale(f.age, size);
    pos.set(this.origin.toRenderX(f.x), f.y, this.origin.toRenderZ(f.z));
    scale.set(size.xz, size.y, size.xz);
    this.mesh.setMatrixAt(i, m.compose(pos, q.setFromAxisAngle(UP, f.turn), scale));
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
