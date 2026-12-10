import { Vector3, type Object3D } from 'three';
import { BOING, boingScale } from '../../copilot/touchFx';

interface Boing {
  readonly object: Object3D;
  t: number;
  /** Sa taille avant le clic, qu'il retrouve exactement. */
  readonly base: Vector3;
}

/**
 * Boing des objets des événements touchés par le copilote (0.4.1 B2) : le même étirement que le
 * décor (`touchFx.boingScale`), sur l'échelle de l'objet, puis sa taille d'avant.
 */
export class StageBoings {
  private readonly list: Boing[] = [];

  start(object: Object3D): void {
    const running = this.list.find((b) => b.object === object);
    if (running) running.t = 0;
    else this.list.push({ object, t: 0, base: object.scale.clone() });
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i] as Boing;
      b.t += dt;
      if (b.t >= BOING.seconds) {
        b.object.scale.copy(b.base);
        this.list.splice(i, 1);
        continue;
      }
      const s = boingScale(b.t);
      const side = 1 - (s - 1) / 2;
      b.object.scale.set(b.base.x * side, b.base.y * s, b.base.z * side);
    }
  }
}
