import { CylinderGeometry, SphereGeometry, type ColorRepresentation } from 'three';
import { PALETTE } from '../palette';
import { GLOW_OWN, PartsBuilder } from '../PartsBuilder';
import { box, chassis, wagon, WAGON_LENGTH, type VehicleModel } from './parts';

// Wagons couverts (GDD §8.2) : voyageurs, lettres, fourgon de queue, arc-en-ciel.

export function createPassengerWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.5, 1.35, 1.4, 0.16), color, { position: [0, 1.48, 0] });
  for (const x of [-1.05, 0, 1.05]) {
    for (const z of [-0.71, 0.71]) {
      b.add(box(0.62, 0.5, 0.04, 0.02, 1), '#FFF4CF', { position: [x, 1.72, z] }, { glow: 1 });
      // Silhouettes rondes aux fenêtres (GDD §8.2).
      b.add(new SphereGeometry(0.15, 8, 6), PALETTE.skin, {
        position: [x, 1.68, z * 1.03],
        scale: [1, 1, 0.35],
      });
    }
  }
  b.add(box(3.75, 0.16, 1.6, 0.07), PALETTE.cream, { position: [0, 2.23, 0] });
  return wagon(b);
}

/** Wagon-lettres : wagon couvert avec un grand panneau blanc de chaque côté. */
export function createLetterWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.5, 1.45, 1.4, 0.16), color, { position: [0, 1.5, 0] });
  b.add(box(3.75, 0.16, 1.6, 0.07), PALETTE.cream, { position: [0, 2.3, 0] });
  for (const z of [-0.715, 0.715]) {
    b.add(box(1.25, 1.05, 0.04, 0.03, 1), PALETTE.white, { position: [0, 1.5, z] });
  }
  return wagon(b, {
    letterPanels: [
      { x: 0, y: 1.5, z: 0.74, rotationY: 0, size: 1.0 },
      { x: 0, y: 1.5, z: -0.74, rotationY: Math.PI, size: 1.0 },
    ],
  });
}

/** Fourgon de queue : petite cabane, vigie sur le toit, lanterne rouge à l'arrière. */
export function createCaboose(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.6, 0.2, 1.45, 0.08), PALETTE.woodDark, { position: [0, 0.88, 0] });
  b.add(box(2.5, 1.35, 1.4, 0.16), color, { position: [0.3, 1.62, 0] });
  for (const z of [-0.71, 0.71]) {
    b.add(box(0.5, 0.45, 0.04, 0.02, 1), '#FFF4CF', { position: [0.3, 1.8, z] }, { glow: 1 });
  }
  b.add(box(2.9, 0.16, 1.65, 0.07), PALETTE.charcoal, { position: [0.3, 2.37, 0] });
  b.add(box(1.0, 0.5, 1.0, 0.1), color, { position: [0.3, 2.68, 0] });
  b.add(box(1.15, 0.12, 1.15, 0.05, 1), PALETTE.charcoal, { position: [0.3, 2.98, 0] });
  // Plateforme arrière avec garde-corps et lanterne.
  for (const z of [-0.62, 0.62]) {
    b.add(new CylinderGeometry(0.04, 0.04, 0.6, 6), PALETTE.sun, { position: [-1.7, 1.28, z] });
  }
  b.add(box(0.06, 0.06, 1.3, 0.02, 1), PALETTE.sun, { position: [-1.7, 1.58, 0] });
  b.add(box(0.2, 0.3, 0.2, 0.05, 1), PALETTE.charcoal, { position: [-1.05, 1.75, 0.55] });
  b.add(
    new SphereGeometry(0.11, 10, 8),
    PALETTE.tomato,
    { position: [-1.17, 1.75, 0.55] },
    { glow: GLOW_OWN },
  );
  return wagon(b);
}

/**
 * Wagon arc-en-ciel (surprise) : caisse crème, toit et bandeaux dorés ; sur chaque flanc, un
 * panneau où défilent des rayures arc-en-ciel (texture animée partagée, `TrainView`).
 */
export function createRainbowWagon(): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.5, 1.35, 1.4, 0.16), PALETTE.cream, { position: [0, 1.48, 0] });
  b.add(box(3.75, 0.16, 1.6, 0.07), PALETTE.violet, { position: [0, 2.24, 0] });
  for (const y of [0.86, 2.1]) {
    b.add(box(3.56, 0.08, 1.44, 0.03, 1), PALETTE.sun, { position: [0, y, 0] });
  }
  return wagon(b, {
    stripePanels: [
      { x: 0, y: 1.48, z: 0.712, rotationY: 0, width: 3.1, height: 1.0 },
      { x: 0, y: 1.48, z: -0.712, rotationY: Math.PI, width: 3.1, height: 1.0 },
    ],
  });
}
