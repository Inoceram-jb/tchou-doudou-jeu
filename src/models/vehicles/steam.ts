import { CylinderGeometry, SphereGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import { box, chassis, HALF_PI, sideWheels, tubeX, type VehicleModel } from './parts';

/** Vapeur rouge (loco de départ) : chaudière à bandes dorées, cheminée évasée, dôme. */
export function createSteamLocomotive(): VehicleModel {
  const L = 4.4;
  const b = new PartsBuilder();
  chassis(b, L, '#9E2A33');
  // Chaudière, bandes dorées, boîte à fumée.
  b.add(tubeX(0.62, 2.5), PALETTE.tomato, { position: [0.6, 1.38, 0], rotation: [0, 0, HALF_PI] });
  for (const x of [-0.3, 0.6, 1.5]) {
    b.add(tubeX(0.65, 0.09), PALETTE.sun, { position: [x, 1.38, 0], rotation: [0, 0, HALF_PI] });
  }
  b.add(tubeX(0.6, 0.3), PALETTE.charcoal, {
    position: [1.95, 1.38, 0],
    rotation: [0, 0, HALF_PI],
  });
  // Visage : disque crème, yeux ronds, reflets, sourire.
  b.add(tubeX(0.52, 0.06), PALETTE.cream, { position: [2.12, 1.38, 0], rotation: [0, 0, HALF_PI] });
  for (const z of [-0.2, 0.2]) {
    b.add(new SphereGeometry(0.11, 14, 10), PALETTE.ink, { position: [2.15, 1.5, z] });
    b.add(new SphereGeometry(0.035, 8, 6), PALETTE.white, { position: [2.24, 1.55, z + 0.03] });
  }
  b.add(new TorusGeometry(0.16, 0.03, 6, 14, Math.PI), PALETTE.ink, {
    position: [2.16, 1.3, 0],
    rotation: [Math.PI, HALF_PI, 0],
  });
  // Cheminée évasée et dôme.
  b.add(new CylinderGeometry(0.3, 0.2, 0.75, 16), PALETTE.ink, { position: [1.5, 2.25, 0] });
  b.add(new CylinderGeometry(0.34, 0.34, 0.1, 16), PALETTE.sun, { position: [1.5, 2.62, 0] });
  b.add(new SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, HALF_PI), PALETTE.sun, {
    position: [0.55, 1.95, 0],
  });
  // Cabine et toit.
  b.add(box(1.45, 1.5, 1.45, 0.16), PALETTE.tomato, { position: [-1.35, 1.52, 0] });
  for (const z of [-0.74, 0.74]) {
    b.add(
      box(0.75, 0.5, 0.04, 0.02, 1),
      PALETTE.window,
      { position: [-1.3, 1.78, z] },
      { glow: 1 },
    );
  }
  b.add(box(1.8, 0.18, 1.7, 0.08), PALETTE.sun, { position: [-1.35, 2.33, 0] });
  // Pare-chocs avant.
  b.add(box(0.18, 0.28, 1.4, 0.06, 1), PALETTE.sun, { position: [2.18, 0.62, 0] });
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.8,
    wheels: sideWheels([1.3, 0.1, -1.1]),
    chimneyTop: [1.5, 2.7, 0],
    driverAt: [-1.3, 1.92, -0.86],
    eyes: { x: 2.15, y: 1.5, spread: 0.2, skin: PALETTE.cream },
  };
}
