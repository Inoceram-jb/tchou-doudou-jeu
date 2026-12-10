import { CylinderGeometry, SphereGeometry, TorusGeometry, type ColorRepresentation } from 'three';
import { createCaramelPondBaseGeometry } from './meshes/caramelPond';
import { createGingerbreadGeometry } from './meshes/gingerbread';
import { createGumdropGeometry } from './meshes/gumdrop';
import { createGummyBearGeometry } from './meshes/gummyBear';
import { createPeppermintGeometry } from './meshes/peppermint';
import { createSwirlLollipopGeometry } from './meshes/swirlLollipop';
import { PALETTE } from './palette';
import type { PartsBuilder } from './PartsBuilder';

/**
 * Décor du pays des Bonbons (addendum 0.4, jalon E), d'après une image de référence : grandes
 * sucettes arc-en-ciel et à la menthe, sucres d'orge, bouquets de petites sucettes, boules de
 * gomme, guimauves, maisons en pain d'épices, mare de caramel. Ajouté **en fin** de `DECOR_KINDS` : aucun draw
 * call de plus, aucun tirage des autres biomes ne bouge. Origine au pied de l'objet, y vers le
 * haut, l'entrée regarde vers +X.
 */
export const CANDY_DECOR_KINDS = [
  'swirlLollipop',
  'peppermint',
  'candyCane',
  'lollipops',
  'gumdrops',
  'marshmallows',
  'gingerbread',
  'caramelPond',
] as const;
export type CandyDecorKind = (typeof CANDY_DECOR_KINDS)[number];

/** Les couleurs de l'arc-en-ciel, de l'extérieur vers le centre d'une sucette. */
const RAINBOW = [
  PALETTE.tomato,
  PALETTE.orange,
  PALETTE.sun,
  PALETTE.apple,
  PALETTE.sky,
  PALETTE.violet,
] as const;
const MINT_RED = '#E8384F';
const STICK = '#FBF6EE';
const STEM = '#4CB860';
const GUMDROPS = ['#4CC46A', '#B05CE0', '#F2475E', '#FF9A3C', '#43A8F0', '#FFD23F'] as const;
// Guimauves rosées : blanches, elles passaient pour des pierres grises à l'ombre.
const MARSHMALLOW = '#FFE0EE';
const MARSHMALLOW_PINK = '#FFA9D0';

const color = <T>(list: readonly T[], i: number): T => list[i % list.length] as T;

/**
 * Tête de sucette, un disque vertical d'axe Z centré en (x, y, z) : des anneaux concentriques
 * (`rings`, de l'extérieur vers le centre), les plus petits un peu plus épais pour bomber.
 */
function swirlHead(
  b: PartsBuilder,
  x: number,
  y: number,
  z: number,
  radius: number,
  rings: readonly ColorRepresentation[],
  segments = 14,
): void {
  rings.forEach((c, i) => {
    const r = radius * (1 - i / rings.length);
    b.add(new CylinderGeometry(r, r, radius * (0.2 + 0.03 * i), segments), c, {
      position: [x, y, z],
      rotation: [Math.PI / 2, 0, 0],
    });
  });
}

/** Bâton blanc, du sol jusqu'au centre de la tête. */
function stick(b: PartsBuilder, x: number, z: number, top: number, r: number, c = STICK): void {
  b.add(new CylinderGeometry(r, r, top, 6), c, { position: [x, top / 2, z] });
}

/** Sucre d'orge planté : tige rayée, crosse rayée vers +X, bout arrondi. */
function candyCane(b: PartsBuilder): void {
  const r = 0.17;
  const bands = 8;
  const band = 0.34;
  for (let i = 0; i < bands; i++) {
    b.add(new CylinderGeometry(r, r, band, 8, 1, true), i % 2 ? PALETTE.white : MINT_RED, {
      position: [0, band * (i + 0.5), 0],
    });
  }
  const top = bands * band;
  const hook = 0.5;
  const pieces = 4;
  for (let i = 0; i < pieces; i++) {
    b.add(new TorusGeometry(hook, r, 6, 4, Math.PI / pieces), i % 2 ? MINT_RED : PALETTE.white, {
      position: [hook, top, 0],
      rotation: [0, 0, (i * Math.PI) / pieces],
    });
  }
  b.add(new CylinderGeometry(r, r, 0.35, 10), MINT_RED, { position: [2 * hook, top - 0.17, 0] });
  b.add(new SphereGeometry(r, 10, 6), MINT_RED, { position: [2 * hook, top - 0.35, 0] });
}

/**
 * Bouquet de petites sucettes sur tige verte (elles remplacent les fleurs). Le plus fréquent du
 * décor : quatre têtes octogonales suffisent (triangles comptés, M1).
 */
export function lollipopBunch(b: PartsBuilder, size = 1): void {
  const spots = [
    [0, 0, 0.95],
    [0.55, 0.35, 0.7],
    [-0.45, 0.4, 0.8],
    [0.2, -0.5, 0.65],
  ] as const;
  spots.forEach(([x, z, h], i) => {
    const top = h * size;
    stick(b, x * size, z * size, top, 0.035 * size, STEM);
    swirlHead(
      b,
      x * size,
      top,
      z * size,
      0.24 * size,
      [color(RAINBOW, i * 2), PALETTE.white, color(RAINBOW, i * 2 + 3)],
      8,
    );
  });
}

/** Boule de gomme : un dôme sucré étanche posé au sol en (x, z). */
function gumdrop(b: PartsBuilder, x: number, z: number, r: number, c: string, yaw = 0): void {
  b.addBuilt(createGumdropGeometry(c), {
    position: [x, 0, z],
    rotation: [0, yaw, 0],
    scale: [r, r, r],
  });
}

/** Guimauve : un cylindre dodu, debout ou couché. */
function marshmallow(
  b: PartsBuilder,
  at: readonly [number, number, number],
  lying: boolean,
  c: ColorRepresentation,
): void {
  b.add(new CylinderGeometry(0.75, 0.75, 1.3, 12), c, {
    position: at,
    rotation: lying ? [Math.PI / 2, 0.6, 0] : [0, 0, 0],
  });
}

/**
 * Mare de caramel (lieu remarquable des Bonbons, sur le modèle de l'oasis) : socle biscuit sablé
 * à talus 45° sous `y = 0`, margelle chocolat, caramel doré à volutes crème et 4 papillotes
 * (`assets/blender/caramelPond.blend`), composés via `addBuilt` avec deux oursons baigneurs,
 * trois sucettes en arc à l'arrière et huit boules de gomme. Avant dégagé vers `+X`.
 */
function caramelPond(b: PartsBuilder): void {
  b.addBuilt(createCaramelPondBaseGeometry());
  // Deux oursons baigneurs (rouge à gauche, jaune à droite), tournés vers l'avant (+X).
  b.addBuilt(createGummyBearGeometry(color(GUMDROPS, 2)), {
    position: [-0.18, -0.48, 1.2],
    rotation: [0, 0.35, 0],
    scale: [1.8, 1.8, 1.8],
  });
  b.addBuilt(createGummyBearGeometry(color(GUMDROPS, 5)), {
    position: [-0.22, -0.48, -1.2],
    rotation: [0, -0.35, 0],
    scale: [1.8, 1.8, 1.8],
  });
  // Bouquet de 3 sucettes plantées dans la berge arrière (-X), disques face à +X.
  b.addBuilt(createSwirlLollipopGeometry(), {
    position: [-1.9, 0.24, 2.62],
    rotation: [0, 1.82, 0],
    scale: [0.82, 0.82, 0.82],
  });
  b.addBuilt(createSwirlLollipopGeometry(), {
    position: [-3.1, 0.24, 0.1],
    rotation: [0, Math.PI / 2, 0],
    scale: [0.94, 0.94, 0.94],
  });
  b.addBuilt(createPeppermintGeometry(), {
    position: [-1.9, 0.24, -2.52],
    rotation: [0, 1.29, 0],
    scale: [0.86, 0.86, 0.86],
  });
  // Huit boules de gomme posées solidement sur la berge biscuit/chocolat.
  const pondGumdrops: readonly (readonly [number, number, number, number, string])[] = [
    [-1.696, 0.36, 3.121, 0.52, '#4CC46A'],
    [-2.771, 0.36, 1.84, 0.46, '#B05CE0'],
    [-2.825, 0.36, -1.728, 0.48, '#4CC46A'],
    [-1.6, 0.36, -3.187, 0.48, '#FFD23F'],
    [2.869, 0.35, -1.829, 0.48, '#4CC46A'],
    [3.177, 0.34, -1.258, 0.4, '#B05CE0'],
    [2.752, 0.33, -2.216, 0.36, '#F2475E'],
    [1.067, 0.36, 3.372, 0.42, '#4CC46A'],
  ];
  pondGumdrops.forEach(([x, y, z, s, c], i) => {
    b.addBuilt(createGumdropGeometry(c), {
      position: [x, y, z],
      rotation: [0, i * 0.61, 0],
      scale: [s, s, s],
    });
  });
}

/** Construit un objet du décor des Bonbons. */
export function candyDecor(b: PartsBuilder, kind: CandyDecorKind): void {
  switch (kind) {
    case 'swirlLollipop':
      b.addBuilt(createSwirlLollipopGeometry());
      break;
    case 'peppermint':
      b.addBuilt(createPeppermintGeometry());
      break;
    case 'candyCane':
      candyCane(b);
      break;
    case 'lollipops':
      lollipopBunch(b);
      break;
    case 'gumdrops':
      for (const [x, z, r, i] of [
        [0, 0, 0.75, 0],
        [1.1, 0.5, 0.55, 1],
        [-0.9, 0.6, 0.6, 2],
        [0.3, -1.05, 0.5, 3],
        [-0.7, -0.8, 0.45, 4],
        [1.2, -0.6, 0.4, 5],
      ] as const) {
        gumdrop(b, x, z, r, color(GUMDROPS, i), i * 0.42);
      }
      break;
    case 'marshmallows':
      marshmallow(b, [0, 0.65, 0], false, MARSHMALLOW);
      marshmallow(b, [1.3, 0.65, 0.6], false, MARSHMALLOW_PINK);
      marshmallow(b, [0.2, 0.75, 1.5], true, MARSHMALLOW);
      marshmallow(b, [0.4, 1.95, 0.2], false, MARSHMALLOW_PINK);
      break;
    case 'gingerbread':
      b.addBuilt(createGingerbreadGeometry());
      break;
    case 'caramelPond':
      caramelPond(b);
      break;
  }
}
