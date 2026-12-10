import { CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry } from 'three';
import { PALETTE } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import {
  box,
  chassis,
  face,
  HALF_PI,
  sideWheels,
  tubeX,
  WHEEL_RADIUS,
  WHEEL_Y,
  type VehicleModel,
} from './parts';

/** Étoile à cinq branches, face vers +Z, centrée (rayons extérieur et intérieur). */
function starGeometry(outer: number, inner: number, depth: number): ExtrudeGeometry {
  const shape = new Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = HALF_PI + (i * Math.PI) / 5;
    if (i === 0) shape.moveTo(r * Math.cos(a), r * Math.sin(a));
    else shape.lineTo(r * Math.cos(a), r * Math.sin(a));
  }
  shape.closePath();
  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.4,
    bevelSize: outer * 0.08,
    bevelSegments: 2,
  });
  geometry.translate(0, 0, -depth / 2);
  return geometry;
}

const STAR_WHEELS = [1.3, 0.1, -1.1];

/**
 * Loco Étoile (surprise, GDD §8.1) : violet pailleté, bandes et toit dorés, une grande étoile
 * dorée sur le devant, des paillettes qui brillent la nuit, des anneaux dorés sur les roues
 * qui brillent la nuit. La traînée d'étoiles est émise par le monde (`sparklesFrom`).
 */
export function createStarLocomotive(): VehicleModel {
  const L = 4.4;
  const b = new PartsBuilder();
  chassis(b, L, '#4B2A6B');
  b.add(tubeX(0.62, 2.5), PALETTE.violet, { position: [0.6, 1.38, 0], rotation: [0, 0, HALF_PI] });
  for (const x of [-0.3, 0.6, 1.5]) {
    b.add(tubeX(0.65, 0.09), PALETTE.sun, { position: [x, 1.38, 0], rotation: [0, 0, HALF_PI] });
  }
  b.add(tubeX(0.6, 0.3), '#5A3480', { position: [1.95, 1.38, 0], rotation: [0, 0, HALF_PI] });
  b.add(tubeX(0.52, 0.06), PALETTE.cream, { position: [2.12, 1.38, 0], rotation: [0, 0, HALF_PI] });
  face(b, 2.15, 1.38);
  // Grande étoile dorée sur un petit mât, au-dessus du nez.
  b.add(new CylinderGeometry(0.07, 0.09, 0.5, 10), PALETTE.sun, { position: [1.5, 2.2, 0] });
  b.add(
    starGeometry(0.42, 0.18, 0.14),
    PALETTE.sun,
    {
      position: [1.5, 2.72, 0],
      rotation: [0, HALF_PI, 0],
    },
    { glow: 1 },
  );
  // Dôme doré.
  b.add(new SphereGeometry(0.3, 16, 10, 0, Math.PI * 2, 0, HALF_PI), PALETTE.sun, {
    position: [0.55, 1.95, 0],
  });
  // Cabine violette, fenêtres, toit doré.
  b.add(box(1.45, 1.5, 1.45, 0.16), PALETTE.violet, { position: [-1.35, 1.52, 0] });
  for (const z of [-0.74, 0.74]) {
    b.add(
      box(0.75, 0.5, 0.04, 0.02, 1),
      PALETTE.window,
      { position: [-1.3, 1.78, z] },
      { glow: 1 },
    );
  }
  b.add(box(1.8, 0.18, 1.7, 0.08), PALETTE.sun, { position: [-1.35, 2.33, 0] });
  // Paillettes : petites perles blanches et dorées sur la chaudière et la cabine.
  const sparkle = new SphereGeometry(0.05, 8, 6);
  let n = 0;
  for (const x of [-0.05, 0.35, 0.8, 1.2]) {
    for (const a of [-1.15, -0.55, 0.05, 0.6, 1.2]) {
      const t = a + (n % 2) * 0.2;
      b.add(
        sparkle,
        n % 3 === 0 ? PALETTE.sun : PALETTE.white,
        {
          position: [x + (n % 2) * 0.12, 1.38 + 0.635 * Math.cos(t), 0.635 * Math.sin(t)],
        },
        { glow: 1 },
      );
      n++;
    }
  }
  for (const z of [-0.735, 0.735]) {
    for (const [x, y] of [
      [-1.85, 1.1],
      [-0.85, 1.25],
      [-1.6, 2.1],
      [-1.05, 1.45],
    ] as const) {
      b.add(sparkle, PALETTE.sun, { position: [x, y, z] }, { glow: 1 });
    }
  }
  // Anneaux dorés sur le côté de chaque roue : ils brillent la nuit.
  for (const x of STAR_WHEELS) {
    for (const z of [-0.77, 0.77]) {
      b.add(
        new TorusGeometry(WHEEL_RADIUS * 0.68, 0.045, 6, 22),
        PALETTE.sun,
        {
          position: [x, WHEEL_Y, z],
        },
        { glow: 1 },
      );
    }
  }
  b.add(box(0.18, 0.28, 1.4, 0.06, 1), PALETTE.sun, { position: [2.18, 0.62, 0] });
  return {
    geometry: b.build(),
    length: L,
    bogieInset: 0.8,
    wheels: sideWheels(STAR_WHEELS),
    driverAt: [-1.3, 1.92, -0.86],
    eyes: { x: 2.15, y: 1.5, spread: 0.2, skin: PALETTE.cream },
  };
}
