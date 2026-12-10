import {
  BoxGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { DEPOT } from '../depot/depotLayout';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Décor du dépôt (GDD §8.3) : un hangar en bois chaleureux, ouvert sur le dessus comme un
 * circuit-jouet posé dans la chambre (la caméra recule au-dessus des murs pour un long train).
 * Repère : sol en y = 0, la caméra regarde vers −z, porte de sortie à droite (+x).
 */
const WALL = '#C98F5B';
const WALL_HEIGHT = 7;
const BACK_Z = -24;
const FRONT_Z = 20;
const LEFT_X = -40;

export function createHangar(): BufferGeometry {
  const b = new PartsBuilder();
  const width = DEPOT.doorX - LEFT_X;
  const midX = (DEPOT.doorX + LEFT_X) / 2;
  const depth = FRONT_Z - BACK_Z;
  const midZ = (FRONT_Z + BACK_Z) / 2;
  // Plancher et lames.
  b.add(new BoxGeometry(width, 0.2, depth), PALETTE.woodLight, { position: [midX, -0.1, midZ] });
  for (let z = BACK_Z + 1.5; z < FRONT_Z; z += 1.5) {
    b.add(new BoxGeometry(width, 0.02, 0.06), PALETTE.woodGroove, { position: [midX, 0.005, z] });
  }
  // Mur du fond : lattes verticales et fenêtres sur le ciel.
  b.add(new BoxGeometry(width, WALL_HEIGHT, 0.6), WALL, {
    position: [midX, WALL_HEIGHT / 2, BACK_Z],
  });
  for (let x = LEFT_X + 2; x < DEPOT.doorX; x += 3) {
    b.add(new BoxGeometry(0.25, WALL_HEIGHT, 0.2), PALETTE.woodDark, {
      position: [x, WALL_HEIGHT / 2, BACK_Z + 0.35],
    });
  }
  for (let x = LEFT_X + 7; x < DEPOT.doorX - 4; x += 10) {
    b.add(new BoxGeometry(4.2, 2.8, 0.25), PALETTE.cream, { position: [x, 4.2, BACK_Z + 0.42] });
    b.add(new BoxGeometry(3.6, 2.2, 0.3), PALETTE.skyBackground, {
      position: [x, 4.2, BACK_Z + 0.45],
    });
    b.add(new BoxGeometry(0.15, 2.2, 0.35), PALETTE.cream, { position: [x, 4.2, BACK_Z + 0.47] });
  }
  // Mur de gauche.
  b.add(new BoxGeometry(0.6, WALL_HEIGHT, depth), WALL, {
    position: [LEFT_X, WALL_HEIGHT / 2, midZ],
  });
  // Mur de droite avec la grande porte ouverte sur la voie de sortie.
  const doorHalf = 4;
  const doorHeight = 5.5;
  const behind = DEPOT.trainZ - doorHalf - BACK_Z;
  const ahead = FRONT_Z - (DEPOT.trainZ + doorHalf);
  b.add(new BoxGeometry(0.6, WALL_HEIGHT, behind), WALL, {
    position: [DEPOT.doorX, WALL_HEIGHT / 2, BACK_Z + behind / 2],
  });
  b.add(new BoxGeometry(0.6, WALL_HEIGHT, ahead), WALL, {
    position: [DEPOT.doorX, WALL_HEIGHT / 2, FRONT_Z - ahead / 2],
  });
  b.add(new BoxGeometry(0.6, WALL_HEIGHT - doorHeight, doorHalf * 2), WALL, {
    position: [DEPOT.doorX, (WALL_HEIGHT + doorHeight) / 2, DEPOT.trainZ],
  });
  b.add(new BoxGeometry(0.8, 0.5, doorHalf * 2 + 0.8), PALETTE.tomato, {
    position: [DEPOT.doorX, doorHeight + 0.25, DEPOT.trainZ],
  });
  // Dehors, la lumière du jour derrière la porte.
  b.add(new BoxGeometry(0.2, doorHeight, doorHalf * 2), PALETTE.skyBackground, {
    position: [DEPOT.doorX + 3, doorHeight / 2, DEPOT.trainZ],
  });
  b.add(new BoxGeometry(3, 0.1, doorHalf * 2), PALETTE.grass, {
    position: [DEPOT.doorX + 1.6, 0.0, DEPOT.trainZ],
  });
  // Lampes sur pied aux coins du plancher (petites boules jaunes, toujours allumées).
  for (const [x, z] of [
    [LEFT_X + 3, BACK_Z + 3],
    [DEPOT.doorX - 3, BACK_Z + 3],
    [LEFT_X + 3, FRONT_Z - 6],
  ] as const) {
    b.add(new CylinderGeometry(0.12, 0.18, 4, 10), PALETTE.charcoal, { position: [x, 2, z] });
    b.add(new SphereGeometry(0.55, 16, 10), PALETTE.sun, { position: [x, 4.3, z] });
  }
  return b.build();
}

/** Plaque tournante : fosse, plateau en bois, couronne dorée et moyeu. */
export function createTurntable(): BufferGeometry {
  const r = DEPOT.table.radius;
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(r + 0.5, r + 0.5, 0.06, 48), PALETTE.charcoal, {
    position: [0, 0.0, 0],
  });
  b.add(new CylinderGeometry(r, r, 0.08, 48), PALETTE.woodDark, { position: [0, 0.02, 0] });
  b.add(new TorusGeometry(r + 0.2, 0.18, 8, 48), PALETTE.sun, {
    position: [0, 0.04, 0],
    rotation: [Math.PI / 2, 0, 0],
  });
  b.add(new CylinderGeometry(0.9, 1.0, 0.2, 24), PALETTE.tomato, { position: [0, 0.08, 0] });
  return b.build();
}

/** Planche de l'étagère des wagons (repère de l'étagère, wagons posés en y = 0). */
export function createShelfPlank(): BufferGeometry {
  const width = DEPOT.shelf.spacing * 8 + 0.3;
  return new PartsBuilder()
    .add(new BoxGeometry(width, 0.12, 0.75), PALETTE.woodDark, { position: [0, -0.07, 0] })
    .add(new BoxGeometry(width, 0.04, 0.05), PALETTE.sun, { position: [0, 0.0, 0.36] })
    .build();
}
