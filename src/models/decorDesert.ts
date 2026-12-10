import {
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import type { PartsBuilder } from './PartsBuilder';

/**
 * Décor du désert (addendum 0.4, jalon B), à la façon d'une carte postale : cactus à bras,
 * palmiers et oasis, tentes rayées, pyramides au loin. Ajouté **en fin** de `DECOR_KINDS` : le
 * `BatchedMesh` du décor ne coûte aucun draw call de plus, et les tirages des autres biomes ne
 * bougent pas. Origine au pied de l'objet, y vers le haut, l'entrée regarde vers +X.
 */
export const DESERT_DECOR_KINDS = [
  'cactus',
  'smallCactus',
  'dryBush',
  'redRock',
  'palm',
  'oasis',
  'tent',
  'pyramid',
] as const;
export type DesertDecorKind = (typeof DESERT_DECOR_KINDS)[number];

const CACTUS = '#3E9E4A';
const CACTUS_FLOWER = '#FF7AA8';
const DRY = '#B98A4E';
const DRY_LIGHT = '#CFA466';
const RED_ROCK = '#C8693F';
const RED_ROCK_LIGHT = '#DE8A55';
const SANDSTONE = '#E6B46A';
const GOLD = '#FFD45C';

/** Faces planes (pyramide, toile de tente) : chaque face garde sa normale. */
function faceted(g: BufferGeometry): BufferGeometry {
  const flat = g.toNonIndexed();
  g.dispose();
  flat.computeVertexNormals();
  return flat;
}

/** Rocher du désert : rouge, posé à plat. */
function redRock(b: PartsBuilder, color: ColorRepresentation = RED_ROCK): void {
  b.add(new IcosahedronGeometry(1.7, 0), color, { position: [0, 0.75, 0], scale: [1.1, 0.6, 0.9] });
  b.add(new IcosahedronGeometry(1, 0), RED_ROCK_LIGHT, {
    position: [0.6, 1.35, -0.2],
    scale: [1, 0.75, 1],
  });
  b.add(new IcosahedronGeometry(0.7, 0), RED_ROCK_LIGHT, { position: [1.6, 0.35, 0.9] });
}

export function desertDecor(
  b: PartsBuilder,
  kind: Exclude<DesertDecorKind, 'cactus' | 'oasis' | 'palm' | 'tent'>,
): void {
  switch (kind) {
    case 'smallCactus':
      b.add(new SphereGeometry(0.55, 12, 9), CACTUS, {
        position: [0, 0.5, 0],
        scale: [1, 1.15, 1],
      });
      b.add(new SphereGeometry(0.14, 8, 6), CACTUS_FLOWER, { position: [0, 1.15, 0] });
      b.add(new SphereGeometry(0.36, 10, 8), CACTUS, {
        position: [0.65, 0.3, 0.35],
        scale: [1, 1.1, 1],
      });
      b.add(new SphereGeometry(0.3, 10, 8), CACTUS, { position: [-0.5, 0.25, -0.45] });
      break;
    case 'dryBush':
      for (const [x, y, z, r, c] of [
        [0, 0.5, 0, 0.62, DRY],
        [0.45, 0.4, 0.3, 0.45, DRY_LIGHT],
        [-0.4, 0.38, -0.25, 0.42, DRY_LIGHT],
        [0.1, 0.8, -0.2, 0.38, DRY],
      ] as const) {
        b.add(new IcosahedronGeometry(r, 1), c, { position: [x, y, z] });
      }
      break;
    case 'redRock':
      redRock(b);
      break;
    case 'pyramid':
      // Socle de grès enfoncé de 5 m : sur une pente, aucun coin dans le vide (0.4.1 B3,
      // `foundations.test.ts` ; il fallait 1,8 m). Pyramide à quatre faces, pointe dorée.
      b.add(faceted(new CylinderGeometry(10.6, 11, 5.2, 4)), SANDSTONE, {
        position: [0, -2.5, 0],
      });
      b.add(faceted(new ConeGeometry(10, 12, 4)), SANDSTONE, { position: [0, 6, 0] });
      b.add(faceted(new ConeGeometry(1.7, 2.04, 4)), GOLD, { position: [0, 11, 0] });
      break;
  }
}
