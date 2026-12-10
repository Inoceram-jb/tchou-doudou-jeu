import { CylinderGeometry, SphereGeometry, type ColorRepresentation } from 'three';
import { BASE_COLORS, PALETTE, type BaseColor } from '../palette';
import { PartsBuilder } from '../PartsBuilder';
import {
  box,
  chassis,
  HALF_PI,
  tubeX,
  wagon,
  WAGON_LENGTH,
  type BalloonSlot,
  type VehicleModel,
} from './parts';

// Wagons de marchandises (GDD §8.2) : bois, citerne, voitures, bétail, jouets.

export function createLogWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.6, 0.22, 1.45, 0.08), color, { position: [0, 0.9, 0] });
  for (const x of [-1.6, 1.6]) {
    for (const z of [-0.62, 0.62]) {
      b.add(new CylinderGeometry(0.06, 0.06, 0.85, 8), color, { position: [x, 1.4, z] });
    }
  }
  const logs: readonly [number, number][] = [
    [-0.3, 1.27],
    [0.3, 1.27],
    [0, 1.78],
  ];
  for (const [z, y] of logs) {
    b.add(tubeX(0.28, 3.3, 14), PALETTE.woodDark, {
      position: [0, y, z],
      rotation: [0, 0, HALF_PI],
    });
    for (const x of [-1.66, 1.66]) {
      b.add(tubeX(0.24, 0.03, 14), PALETTE.woodLight, {
        position: [x, y, z],
        rotation: [0, 0, HALF_PI],
      });
    }
  }
  return wagon(b);
}

export function createTankWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.4, 0.2, 1.2, 0.08), PALETTE.charcoal, { position: [0, 0.86, 0] });
  b.add(tubeX(0.68, 3.0, 22), color, { position: [0, 1.6, 0], rotation: [0, 0, HALF_PI] });
  for (const x of [-1.5, 1.5]) {
    b.add(new SphereGeometry(0.68, 22, 12), color, { position: [x, 1.6, 0], scale: [0.35, 1, 1] });
  }
  for (const x of [-0.9, 0.9]) {
    b.add(tubeX(0.7, 0.08, 22), PALETTE.cream, {
      position: [x, 1.6, 0],
      rotation: [0, 0, HALF_PI],
    });
  }
  b.add(new CylinderGeometry(0.25, 0.25, 0.25, 14), PALETTE.cream, { position: [0, 2.35, 0] });
  return wagon(b);
}

/** Porte-voitures : plateau et deux petites voitures de couleurs différentes du wagon. */
export function createCarWagon(color: BaseColor): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.6, 0.18, 1.45, 0.07), PALETTE[color], { position: [0, 0.87, 0] });
  for (const z of [-0.7, 0.7]) {
    b.add(box(3.6, 0.12, 0.06, 0.02, 1), PALETTE[color], { position: [0, 1.05, z] });
  }
  const others = BASE_COLORS.filter((c) => c !== color);
  [0.88, -0.88].forEach((x, i) => {
    const car = PALETTE[others[(i * 2 + 1) % others.length] as BaseColor];
    b.add(box(1.45, 0.42, 0.95, 0.16), car, { position: [x, 1.25, 0] });
    b.add(box(0.8, 0.36, 0.85, 0.14), car, { position: [x - 0.1, 1.6, 0] });
    b.add(
      box(0.7, 0.24, 0.87, 0.06, 1),
      PALETTE.window,
      { position: [x - 0.1, 1.62, 0] },
      { glow: 1 },
    );
    for (const dx of [-0.45, 0.45]) {
      for (const z of [-0.45, 0.45]) {
        b.add(new CylinderGeometry(0.15, 0.15, 0.1, 12), PALETTE.ink, {
          position: [x + dx, 1.07, z],
          rotation: [HALF_PI, 0, 0],
        });
      }
    }
  });
  return wagon(b);
}

/** Bétail : ridelles à claire-voie, une vache et un mouton qui dépassent. */
export function createCattleWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.6, 0.2, 1.45, 0.08), color, { position: [0, 0.88, 0] });
  for (const y of [1.15, 1.5, 1.85]) {
    for (const z of [-0.68, 0.68]) {
      b.add(box(3.5, 0.14, 0.08, 0.03, 1), color, { position: [0, y, z] });
    }
  }
  for (const x of [-1.72, 1.72]) {
    b.add(box(0.1, 1.15, 1.42, 0.04, 1), color, { position: [x, 1.45, 0] });
  }
  // Vache blanche à taches, tête qui dépasse à l'avant.
  b.add(box(1.5, 0.75, 0.95, 0.2), PALETTE.white, { position: [0.55, 1.55, 0] });
  b.add(new SphereGeometry(0.2, 10, 8), PALETTE.ink, { position: [0.4, 1.95, 0.2] });
  b.add(box(0.5, 0.5, 0.45, 0.14), PALETTE.white, { position: [1.25, 2.1, 0] });
  b.add(box(0.22, 0.26, 0.4, 0.08, 1), '#F4A6B8', { position: [1.5, 2.0, 0] });
  for (const z of [-0.28, 0.28]) {
    b.add(box(0.1, 0.12, 0.2, 0.04, 1), PALETTE.ink, { position: [1.15, 2.32, z] });
    b.add(new SphereGeometry(0.05, 8, 6), PALETTE.ink, { position: [1.48, 2.2, z * 0.5] });
  }
  // Mouton tout rond.
  for (const [x, y, z] of [
    [-0.9, 1.7, 0],
    [-0.65, 1.85, 0.2],
    [-1.15, 1.85, -0.2],
    [-0.9, 2.0, 0],
  ] as const) {
    b.add(new SphereGeometry(0.3, 12, 8), PALETTE.cream, { position: [x, y, z] });
  }
  b.add(new SphereGeometry(0.2, 12, 8), PALETTE.charcoal, { position: [-0.35, 2.05, -0.2] });
  return wagon(b);
}

/** Jouets / cirque : ballons sur leurs ficelles (`TOY_WAGON_BALLOONS`) et une girafe en peluche. */
export function createToyWagon(color: ColorRepresentation): VehicleModel {
  const b = new PartsBuilder();
  chassis(b, WAGON_LENGTH, PALETTE.charcoal);
  b.add(box(3.6, 0.2, 1.45, 0.08), color, { position: [0, 0.88, 0] });
  for (const z of [-0.68, 0.68]) {
    b.add(box(3.6, 0.55, 0.1, 0.04, 1), color, { position: [0, 1.25, z] });
  }
  for (const x of [-1.75, 1.75]) {
    b.add(box(0.1, 0.55, 1.4, 0.04, 1), color, { position: [x, 1.25, 0] });
  }
  // Girafe.
  b.add(box(0.75, 0.45, 0.38, 0.14), PALETTE.sun, { position: [0.8, 1.55, 0] });
  b.add(new CylinderGeometry(0.1, 0.13, 0.9, 10), PALETTE.sun, {
    position: [1.15, 2.05, 0],
    rotation: [0, 0, -0.35],
  });
  b.add(box(0.38, 0.22, 0.24, 0.08, 1), PALETTE.sun, { position: [1.38, 2.5, 0] });
  for (const z of [-0.08, 0.08]) {
    b.add(new CylinderGeometry(0.025, 0.025, 0.16, 6), PALETTE.woodDark, {
      position: [1.3, 2.68, z],
    });
  }
  for (const [x, y, z] of [
    [0.65, 1.7, 0.2],
    [0.95, 1.62, -0.2],
    [1.08, 1.9, 0.11],
  ] as const) {
    b.add(new SphereGeometry(0.07, 8, 6), PALETTE.orange, { position: [x, y, z] });
  }
  return { ...wagon(b), balloons: TOY_WAGON_BALLOONS };
}

/**
 * Les ballons du wagon de jouets, à l'arrière : à part de la carrosserie (`TrainView`), ce sont
 * eux qui s'envolent (le premier seul, gare passée sans s'arrêter), puis ils regonflent.
 */
export const TOY_WAGON_BALLOONS: readonly BalloonSlot[] = [
  { x: -1.3, y: 2.85, z: 0.15, color: 'violet' },
  { x: -0.4, y: 2.75, z: 0.2, color: 'tomato' },
  { x: -0.9, y: 2.55, z: -0.25, color: 'sky' },
];
