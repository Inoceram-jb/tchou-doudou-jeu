import type { Mesh, Object3D } from 'three';
import { createBalloon } from '../../models/eventProps';
import type { StageKit } from './StageKit';

interface Flyer {
  readonly mesh: Mesh;
  x: number;
  y: number;
  z: number;
  readonly vx: number;
  readonly vz: number;
  t: number;
  readonly life: number;
  readonly bob: number;
}

/**
 * Cadrage des objets volants (caméra de poursuite : 8,5 m de haut, le haut de l'image est à
 * ≈ 10° au-dessus de l'horizontale) : assez loin et assez bas pour passer dans le ciel visible,
 * et ils avancent avec le train pour rester à l'écran le temps qu'on les regarde.
 */
const BALLOON = { ahead: 170, side: 45, altitude: 13, scale: 1.6, drift: 2, follow: 0.6, life: 50 };

/** Montgolfières (GDD §6.3) : plusieurs peuvent voler en même temps. */
export class BalloonEvent {
  private readonly flyers: Flyer[] = [];

  constructor(private readonly kit: StageKit) {}

  /** Montgolfières en vol (debug, e2e). */
  get count(): number {
    return this.flyers.length;
  }

  /** Ce que le copilote peut toucher : chaque montgolfière en vol. */
  collect(out: Object3D[]): void {
    for (const f of this.flyers) out.push(f.mesh);
  }

  start(side: 1 | -1, color: number): boolean {
    const { fx, fz, rx, rz, x, z } = this.kit.frame();
    const mesh = this.kit.mesh(createBalloon(color));
    mesh.scale.setScalar(BALLOON.scale);
    this.kit.group.add(mesh);
    const px = x + fx * BALLOON.ahead + rx * side * BALLOON.side;
    const pz = z + fz * BALLOON.ahead + rz * side * BALLOON.side;
    const follow = Math.max(0, this.kit.speed) * BALLOON.follow;
    this.flyers.push({
      mesh,
      x: px,
      y: this.kit.world.ground(px, pz) + BALLOON.altitude,
      z: pz,
      vx: -rx * side * BALLOON.drift + fx * follow,
      vz: -rz * side * BALLOON.drift + fz * follow,
      t: 0,
      life: BALLOON.life,
      bob: 0.8,
    });
    return true;
  }

  update(dt: number): void {
    const origin = this.kit.world.origin;
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i] as Flyer;
      f.t += dt;
      f.x += f.vx * dt;
      f.z += f.vz * dt;
      f.mesh.position.set(
        origin.toRenderX(f.x),
        f.y + Math.sin(f.t * 0.8) * f.bob,
        origin.toRenderZ(f.z),
      );
      if (f.t >= f.life) {
        this.kit.release(f.mesh);
        this.flyers.splice(i, 1);
      }
    }
  }

  dispose(): void {
    for (const f of this.flyers) this.kit.release(f.mesh);
    this.flyers.length = 0;
  }
}
