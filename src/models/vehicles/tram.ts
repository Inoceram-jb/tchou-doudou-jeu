import { CylinderGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import { box, chassis, face, sideWheels, type VehicleModel } from './parts';

/** Tram de ville vert : grandes vitres, pantographe, cloche à l'avant. */
export function createTram(): VehicleModel {
  const L = 4.8;
  const b = new PartsBuilder();
  chassis(b, L, PALETTE.charcoal);
  b.add(box(4.4, 1.85, 1.5, 0.25), PALETTE.apple, { position: [0, 1.72, 0] });
  b.add(box(4.42, 0.22, 1.52, 0.06, 1), PALETTE.sun, { position: [0, 1.0, 0] });
  for (let x = -1.6; x <= 1.61; x += 0.8) {
    for (const z of [-0.76, 0.76]) {
      b.add(box(0.6, 0.6, 0.04, 0.03, 1), PALETTE.window, { position: [x, 2.05, z] }, { glow: 1 });
    }
  }
  b.add(box(0.04, 0.7, 1.1, 0.03, 1), PALETTE.window, { position: [2.21, 2.0, 0] }, { glow: 1 });
  face(b, 2.22, 1.35, 0.32);
  b.add(box(4.0, 0.14, 1.3, 0.06, 1), PALETTE.cream, { position: [0, 2.7, 0] });
  // Pantographe : socle, losange, frotteur.
  b.add(box(0.5, 0.1, 0.5, 0.03, 1), PALETTE.charcoal, { position: [0, 2.82, 0] });
  for (const tilt of [0.65, -0.65]) {
    b.add(new CylinderGeometry(0.03, 0.03, 0.55, 6), PALETTE.charcoal, {
      position: [tilt * 0.2, 3.02, 0],
      rotation: [0, 0, tilt],
    });
  }
  b.add(box(0.1, 0.05, 1.0, 0.02, 1), PALETTE.charcoal, { position: [0, 3.25, 0] });
  // Cloche.
  b.add(new CylinderGeometry(0.08, 0.17, 0.22, 14), PALETTE.sun, { position: [1.85, 2.9, 0] });
  b.add(box(0.18, 0.28, 1.4, 0.06, 1), PALETTE.sun, { position: [2.32, 0.62, 0] });
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.8,
    wheels: sideWheels([1.5, 0.7, -0.7, -1.5]),
    driverAt: [1.6, 2.12, -0.9],
    eyes: { x: 2.22, y: 1.47, spread: 0.32, skin: PALETTE.apple },
  };
}
