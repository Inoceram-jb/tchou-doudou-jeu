import { CylinderGeometry, TorusGeometry, type BufferGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Heurtoir rigolo (GDD §5.5) : un bloc de bois rayé et un gros ressort qui fait « boing ».
 * Deux géométries : le socle fixe et le ressort (à part pour pouvoir le comprimer).
 * Le tampon du ressort regarde vers +X (côté d'où arrive le train en marche arrière).
 */
export function createBufferStopBase(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new RoundedBoxGeometry(0.7, 1.1, 2.0, 3, 0.12), PALETTE.tomato, { position: [0, 0.75, 0] });
  for (const z of [-0.55, 0.05, 0.65]) {
    b.add(new RoundedBoxGeometry(0.72, 1.12, 0.22, 2, 0.05), PALETTE.white, {
      position: [0, 0.75, z - 0.05],
    });
  }
  return b.build();
}

/** Ressort le long de +X, de x = 0 (fixé au socle) à x = 1 (tampon). */
export function createBufferStopSpring(): BufferGeometry {
  const b = new PartsBuilder();
  for (let i = 0; i < 5; i++) {
    b.add(new TorusGeometry(0.32, 0.06, 8, 18), PALETTE.sun, {
      position: [0.12 + i * 0.17, 0, 0],
      rotation: [0, Math.PI / 2, 0],
    });
  }
  b.add(new CylinderGeometry(0.45, 0.45, 0.14, 18), PALETTE.sky, {
    position: [1.0, 0, 0],
    rotation: [0, 0, Math.PI / 2],
  });
  return b.build();
}
