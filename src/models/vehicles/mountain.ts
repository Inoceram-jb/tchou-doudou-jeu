import { CylinderGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import { box, chassis, face, HALF_PI, sideWheels, tubeX, type VehicleModel } from './parts';

/** Loco de montagne orange : petite et trapue, cheminée courte, cloche de vache sur le côté. */
export function createMountainLocomotive(): VehicleModel {
  const L = 3.6;
  const b = new PartsBuilder();
  chassis(b, L, '#6B3A1E');
  b.add(tubeX(0.66, 1.7), PALETTE.orange, { position: [0.62, 1.4, 0], rotation: [0, 0, HALF_PI] });
  b.add(tubeX(0.69, 0.1), PALETTE.sun, { position: [0.5, 1.4, 0], rotation: [0, 0, HALF_PI] });
  b.add(tubeX(0.64, 0.25), PALETTE.charcoal, {
    position: [1.55, 1.4, 0],
    rotation: [0, 0, HALF_PI],
  });
  b.add(tubeX(0.55, 0.06), PALETTE.cream, { position: [1.7, 1.4, 0], rotation: [0, 0, HALF_PI] });
  face(b, 1.72, 1.38);
  b.add(new CylinderGeometry(0.34, 0.26, 0.5, 16), PALETTE.ink, { position: [1.05, 2.25, 0] });
  b.add(new CylinderGeometry(0.38, 0.38, 0.1, 16), PALETTE.sun, { position: [1.05, 2.52, 0] });
  b.add(box(1.4, 1.65, 1.55, 0.18), PALETTE.orange, { position: [-0.98, 1.6, 0] });
  for (const z of [-0.79, 0.79]) {
    b.add(box(0.7, 0.5, 0.04, 0.02, 1), PALETTE.window, { position: [-0.95, 1.9, z] }, { glow: 1 });
  }
  b.add(box(1.7, 0.18, 1.8, 0.08), PALETTE.charcoal, { position: [-0.98, 2.5, 0] });
  // Cloche de vache sur le côté, avec sa sangle.
  b.add(box(0.08, 0.5, 0.06, 0.02, 1), PALETTE.woodDark, { position: [0.2, 1.25, 0.8] });
  b.add(new CylinderGeometry(0.11, 0.2, 0.3, 12), PALETTE.sun, { position: [0.2, 0.95, 0.86] });
  b.add(new SphereGeometry(0.06, 8, 6), PALETTE.ink, { position: [0.2, 0.78, 0.86] });
  b.add(box(0.18, 0.28, 1.4, 0.06, 1), PALETTE.sun, { position: [1.85, 0.62, 0] });
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.6,
    wheels: sideWheels([1.0, 0, -1.0]),
    chimneyTop: [1.05, 2.6, 0],
    driverAt: [-0.95, 2.02, -0.92],
    eyes: { x: 1.72, y: 1.5, spread: 0.2, skin: PALETTE.cream },
  };
}
