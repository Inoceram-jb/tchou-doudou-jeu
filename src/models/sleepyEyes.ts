import { SphereGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';
import type { EyeSpot } from './vehicles';

/**
 * Yeux fermés d'une loco qui dort (fin de session, GDD §10.3) : une paupière de la couleur du
 * visage sur chaque œil, et un petit arc sombre (œil fermé). Repère de la loco.
 */
export function sleepyEyesGeometry(eyes: EyeSpot): BufferGeometry {
  const b = new PartsBuilder();
  for (const z of [-eyes.spread, eyes.spread]) {
    b.add(new SphereGeometry(0.13, 14, 10), eyes.skin, { position: [eyes.x + 0.01, eyes.y, z] });
    b.add(new TorusGeometry(0.075, 0.02, 5, 12, Math.PI), PALETTE.ink, {
      position: [eyes.x + 0.13, eyes.y + 0.01, z],
      rotation: [Math.PI, Math.PI / 2, 0],
    });
  }
  return b.build();
}
