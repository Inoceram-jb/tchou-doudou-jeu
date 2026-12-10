import type { Mesh, Object3D } from 'three';
import { createToyCar } from '../../models/eventProps';
import { BASE_COLORS, PALETTE, type BaseColor } from '../../models/palette';
import { pointOnCourse, type Course } from '../../world/featureCourses';
import type { StageKit } from './StageKit';

interface Car {
  readonly mesh: Mesh;
  along: number;
}

const CAR_SPEED = 6;

/**
 * Cortège au passage à niveau (GDD §6.3) : des petites voitures attendent que le train soit
 * passé, puis traversent.
 */
export class ConvoyEvent {
  private cars: Car[] = [];
  private convoy: { road: Course; endS: number; waiting: boolean; wait: number } | null = null;

  constructor(private readonly kit: StageKit) {}

  get active(): boolean {
    return this.convoy !== null;
  }

  /** Rang de la pièce du passage à niveau occupé (ses voitures en attente s'effacent), ou `null`. */
  get crossing(): number | null {
    return this.convoy?.road.segment.index ?? null;
  }

  /** Ce que le copilote peut toucher : chaque voiture du cortège. */
  collect(out: Object3D[]): void {
    for (const car of this.cars) out.push(car.mesh);
  }

  start(): boolean {
    if (this.convoy) return false;
    const crossing = this.kit.world.crossingAhead();
    if (!crossing?.road) return false;
    this.convoy = {
      road: crossing.road,
      endS: crossing.startS + crossing.length,
      waiting: true,
      wait: 0,
    };
    const count = 4;
    this.cars = Array.from({ length: count }, (_, i) => {
      const color = PALETTE[BASE_COLORS[(i * 2 + 1) % BASE_COLORS.length] as BaseColor];
      const mesh = this.kit.mesh(createToyCar(color));
      this.kit.group.add(mesh);
      return { mesh, along: 8 + i * 4.2 };
    });
    return true;
  }

  /** `tail` : l'arrière du train (abscisse). */
  update(dt: number, tail: number): void {
    const c = this.convoy;
    if (!c) return;
    if (c.waiting && tail > c.endS + 3) {
      c.wait += dt;
      if (c.wait > 1) c.waiting = false;
    }
    const world = this.kit.world;
    for (const car of this.cars) {
      if (!c.waiting) car.along -= CAR_SPEED * dt;
      const p = pointOnCourse(c.road, car.along);
      const ahead = pointOnCourse(c.road, car.along - 1);
      const y = world.ground(p.x, p.z) + 0.1;
      car.mesh.position.set(world.origin.toRenderX(p.x), y, world.origin.toRenderZ(p.z));
      car.mesh.rotation.y = Math.atan2(-(ahead.z - p.z), ahead.x - p.x);
    }
    if (!c.waiting && this.cars.every((car) => car.along < -45)) {
      for (const car of this.cars) this.kit.release(car.mesh);
      this.cars = [];
      this.convoy = null;
    }
  }

  dispose(): void {
    for (const car of this.cars) this.kit.release(car.mesh);
    this.cars = [];
  }
}
