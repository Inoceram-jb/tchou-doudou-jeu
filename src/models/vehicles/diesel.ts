import { CylinderGeometry, SphereGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import { box, chassis, face, HALF_PI, sideWheels, type VehicleModel } from './parts';

/** Diesel jaune : long capot, cabine à l'arrière, gyrophare orange sur le toit. */
export function createDieselLocomotive(): VehicleModel {
  const L = 4.6;
  const b = new PartsBuilder();
  chassis(b, L, PALETTE.charcoal);
  b.add(box(3.0, 1.1, 1.25, 0.2), PALETTE.sun, { position: [0.62, 1.32, 0] });
  b.add(box(3.02, 0.16, 1.28, 0.05, 1), PALETTE.orange, { position: [0.62, 1.05, 0] });
  // La plaque du visage, claire : le sourire foncé s'y voit (0.7 D6 ; anthracite avant).
  b.add(box(0.08, 0.55, 0.9, 0.03, 1), PALETTE.cream, { position: [2.13, 1.28, 0] });
  face(b, 2.16, 1.45);
  b.add(box(1.35, 1.7, 1.45, 0.18), PALETTE.sun, { position: [-1.55, 1.62, 0] });
  for (const z of [-0.74, 0.74]) {
    b.add(box(0.8, 0.5, 0.04, 0.02, 1), PALETTE.window, { position: [-1.5, 1.95, z] }, { glow: 1 });
  }
  b.add(box(0.04, 0.45, 1.0, 0.02, 1), PALETTE.window, { position: [-0.86, 1.98, 0] }, { glow: 1 });
  b.add(box(1.6, 0.16, 1.65, 0.07), PALETTE.orange, { position: [-1.55, 2.55, 0] });
  // Gyrophare.
  b.add(new CylinderGeometry(0.16, 0.18, 0.1, 14), PALETTE.charcoal, {
    position: [-1.55, 2.68, 0],
  });
  b.add(new SphereGeometry(0.2, 14, 10, 0, Math.PI * 2, 0, HALF_PI), PALETTE.orange, {
    position: [-1.55, 2.72, 0],
  });
  b.add(box(0.18, 0.28, 1.4, 0.06, 1), PALETTE.orange, { position: [2.2, 0.62, 0] });
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.8,
    wheels: sideWheels([1.6, 0.6, -0.7, -1.7]),
    driverAt: [-1.5, 2.08, -0.86],
    eyes: { x: 2.16, y: 1.57, spread: 0.2, skin: PALETTE.sun },
  };
}
