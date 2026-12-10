import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  type Material,
  type Object3D,
} from 'three';
import { PALETTE } from '../models/palette';
import type { BalloonSlot, VehicleModel } from '../models/vehicles';
import { createToyBalloon, TOY_BALLOON_DROP } from '../models/wagonProps';
import { BalloonRack } from '../wagons/toys';

const local = new Matrix4();
const size = { xz: 1, y: 1 };

/**
 * Les ballons des wagons de jouets (addendum 0.3 §9), à part de la carrosserie : ceux qui
 * s'envolent quittent leur wagon, puis regonflent depuis son fond (`BalloonRack`). Un seul
 * maillage instancié pour tout le train (1 draw call), teint par la couleur d'instance
 * (`dressedWood` : le ballon, pas la ficelle) ; aucun sans wagon de jouets.
 */
export class TrainBalloons {
  readonly mesh: InstancedMesh | null = null;
  /** Chaque ballon : son véhicule et sa place sur lui. */
  private readonly slots: { readonly vehicle: number; readonly slot: BalloonSlot }[] = [];
  private readonly rack: BalloonRack;

  constructor(models: readonly VehicleModel[], material: Material) {
    models.forEach((model, vehicle) => {
      for (const slot of model.balloons ?? []) this.slots.push({ vehicle, slot });
    });
    this.rack = new BalloonRack(this.slots.map((b) => b.vehicle));
    if (this.slots.length === 0) return;
    const mesh = new InstancedMesh(createToyBalloon(), material, this.slots.length);
    mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    mesh.name = 'wagonBalloons';
    const color = new Color();
    this.slots.forEach(({ slot }, i) => mesh.setColorAt(i, color.set(PALETTE[slot.color])));
    this.mesh = mesh;
  }

  /** Jusqu'à `count` ballons du wagon `vehicle` s'envolent : il ne les a plus ; leurs places. */
  pop(vehicle: number, count: number): BalloonSlot[] {
    return this.rack.take(vehicle, count).map((i) => (this.slots[i] as { slot: BalloonSlot }).slot);
  }

  /** Le wagon du ballon `instance` (copilote : toucher un ballon fait sautiller son wagon). */
  vehicleOf(instance: number): number {
    return this.slots[instance]?.vehicle ?? -1;
  }

  /** Une image : les ballons regonflent, et suivent leur wagon (`bodies`, déjà placés). */
  update(bodies: readonly Object3D[], dt: number): void {
    const mesh = this.mesh;
    if (!mesh) return;
    this.rack.tick(dt);
    for (let i = 0; i < this.slots.length; i++) {
      const { vehicle, slot } = this.slots[i] as (typeof this.slots)[number];
      const body = bodies[vehicle] as Object3D;
      body.updateMatrix();
      this.rack.scale(i, size);
      // Le bout de la ficelle reste au fond du wagon : le ballon monte en gonflant.
      local.makeScale(size.xz, size.y, size.xz);
      local.setPosition(slot.x, slot.y - TOY_BALLOON_DROP * (1 - size.y), slot.z);
      mesh.setMatrixAt(i, local.premultiply(body.matrix));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.dispose();
  }
}
