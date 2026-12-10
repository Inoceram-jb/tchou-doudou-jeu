import {
  CylinderGeometry,
  SphereGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { BASE_COLORS, PALETTE, type BaseColor } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Accessoires des événements spontanés (GDD §6.3), style jouet : montgolfière à quartiers
 * colorés, voiture du cortège. Regard vers +X. L'avion est un maillage Blender
 * (`meshes/plane.ts`).
 */
export function createBalloon(first: number): BufferGeometry {
  const b = new PartsBuilder();
  const gores = 8;
  for (let i = 0; i < gores; i++) {
    const color = PALETTE[BASE_COLORS[(first + i) % BASE_COLORS.length] as BaseColor];
    b.add(new SphereGeometry(4, 6, 12, (i / gores) * Math.PI * 2, (Math.PI * 2) / gores), color, {
      position: [0, 7, 0],
      scale: [1, 1.15, 1],
    });
  }
  for (const [x, z] of [
    [-0.6, -0.6],
    [0.6, -0.6],
    [-0.6, 0.6],
    [0.6, 0.6],
  ] as const) {
    b.add(new CylinderGeometry(0.03, 0.03, 2.6, 4), PALETTE.charcoal, {
      position: [x, 1.9, z],
    });
  }
  b.add(new RoundedBoxGeometry(1.6, 1, 1.6, 1, 0.12), PALETTE.woodDark, { position: [0, 0.5, 0] });
  return b.build();
}

export function createToyCar(color: ColorRepresentation): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new RoundedBoxGeometry(2.6, 0.75, 1.5, 2, 0.25), color, { position: [0, 0.65, 0] });
  b.add(new RoundedBoxGeometry(1.4, 0.65, 1.35, 2, 0.22), color, { position: [-0.2, 1.25, 0] });
  b.add(new RoundedBoxGeometry(1.25, 0.45, 1.38, 1, 0.08), PALETTE.window, {
    position: [-0.2, 1.27, 0],
  });
  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.72, 0.72]) {
      b.add(new CylinderGeometry(0.32, 0.32, 0.22, 14), PALETTE.ink, {
        position: [x, 0.32, z],
        rotation: [Math.PI / 2, 0, 0],
      });
    }
  }
  for (const z of [-0.45, 0.45]) {
    b.add(new SphereGeometry(0.12, 8, 6), '#FFF1B8', { position: [1.3, 0.7, z] }, { glow: 1 });
  }
  return b.build();
}
