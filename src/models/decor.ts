import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  IcosahedronGeometry,
  SphereGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CANDY_DECOR_KINDS, candyDecor, type CandyDecorKind } from './decorCandy';
import { DESERT_DECOR_KINDS, desertDecor, type DesertDecorKind } from './decorDesert';
import { createCactusGeometry } from './meshes/cactus';
import { createOasisGeometry } from './meshes/oasis';
import { createPalmGeometry } from './meshes/palm';
import { createPeppermintGeometry } from './meshes/peppermint';
import { createPineTreeGeometry, createSnowPineGeometry } from './meshes/snowPine';
import { createSwirlLollipopGeometry } from './meshes/swirlLollipop';
import { createTentGeometry } from './meshes/tent';
import type { Habitat } from '../world/habitat';
import { PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Décor procédural « jouet » par biome (GDD §5.6) : formes rondes, couleurs franches.
 * Origine au pied de l'objet, y vers le haut ; les objets orientés regardent vers +X.
 */
export const DECOR_KINDS = [
  // Partout
  'roundTree',
  'pineTree',
  'bush',
  'fence',
  'flowers',
  // Campagne
  'haystack',
  'barn',
  'farmhouse',
  'windmill',
  'scarecrow',
  // Forêt
  'mushroom',
  'mossRock',
  'cabin',
  // Montagne
  'snowPine',
  'rock',
  'chalet',
  // Ville
  'building',
  'tallBuilding',
  'lamppost',
  'fountain',
  'kiosk',
  'crane',
  // Biomes rares (addendum 0.4) : toujours en fin de liste.
  ...DESERT_DECOR_KINDS,
  ...CANDY_DECOR_KINDS,
] as const;

export type DecorKind = (typeof DECOR_KINDS)[number];

/** Lieux remarquables du décor : les voir du train fait gagner leur autocollant (addendum 0.4). */
export const LANDMARKS = ['oasis', 'caramelPond'] as const satisfies readonly DecorKind[];
export type Landmark = (typeof LANDMARKS)[number];
export const isLandmark = (kind: DecorKind): kind is Landmark =>
  (LANDMARKS as readonly DecorKind[]).includes(kind);

/** Teinte par instance : variation de verts, couleurs pastel (façades), ou aucune. */
export type DecorTint = 'leaf' | 'pastel' | 'none';

export interface DecorInfo {
  /** Rayon d'encombrement au sol (espacement et distance à la voie). */
  readonly radius: number;
  readonly tint: DecorTint;
  readonly capacity: number;
  readonly castShadow: boolean;
  /** Où il se pose (absent : sur la terre ferme, jamais sur l'eau). */
  readonly habitat?: Habitat;
}

export const DECOR_INFO: Readonly<Record<DecorKind, DecorInfo>> = {
  roundTree: { radius: 2, tint: 'leaf', capacity: 1000, castShadow: true },
  pineTree: { radius: 1.6, tint: 'leaf', capacity: 1000, castShadow: true },
  bush: { radius: 1.3, tint: 'leaf', capacity: 700, castShadow: true },
  fence: { radius: 0.5, tint: 'none', capacity: 900, castShadow: false },
  flowers: { radius: 1, tint: 'none', capacity: 500, castShadow: false },
  haystack: { radius: 1.4, tint: 'none', capacity: 200, castShadow: true },
  barn: { radius: 4.2, tint: 'none', capacity: 60, castShadow: true },
  farmhouse: { radius: 3.6, tint: 'none', capacity: 60, castShadow: true },
  windmill: { radius: 3, tint: 'none', capacity: 40, castShadow: true },
  scarecrow: { radius: 0.9, tint: 'none', capacity: 80, castShadow: true },
  mushroom: { radius: 1.6, tint: 'none', capacity: 250, castShadow: true },
  mossRock: { radius: 1.6, tint: 'none', capacity: 250, castShadow: true },
  cabin: { radius: 3.2, tint: 'none', capacity: 60, castShadow: true },
  snowPine: { radius: 1.6, tint: 'none', capacity: 700, castShadow: true },
  rock: { radius: 2, tint: 'none', capacity: 350, castShadow: true },
  chalet: { radius: 3.8, tint: 'none', capacity: 80, castShadow: true },
  building: { radius: 3.8, tint: 'pastel', capacity: 300, castShadow: true },
  tallBuilding: { radius: 4.2, tint: 'pastel', capacity: 160, castShadow: true },
  lamppost: { radius: 0.6, tint: 'none', capacity: 300, castShadow: false },
  fountain: { radius: 2.6, tint: 'none', capacity: 40, castShadow: true },
  kiosk: { radius: 3, tint: 'none', capacity: 40, castShadow: true },
  crane: { radius: 3, tint: 'none', capacity: 30, castShadow: true },
  cactus: { radius: 1.4, tint: 'none', capacity: 500, castShadow: true },
  smallCactus: { radius: 1, tint: 'none', capacity: 400, castShadow: true },
  dryBush: { radius: 1, tint: 'none', capacity: 400, castShadow: true },
  redRock: { radius: 2.2, tint: 'none', capacity: 300, castShadow: true },
  palm: { radius: 1.8, tint: 'none', capacity: 200, castShadow: true },
  oasis: { radius: 6, tint: 'none', capacity: 30, castShadow: true },
  tent: { radius: 2.8, tint: 'none', capacity: 80, castShadow: true },
  pyramid: { radius: 11, tint: 'none', capacity: 12, castShadow: true },
  swirlLollipop: { radius: 1.6, tint: 'none', capacity: 300, castShadow: true },
  peppermint: { radius: 1.4, tint: 'none', capacity: 300, castShadow: true },
  candyCane: { radius: 1, tint: 'none', capacity: 300, castShadow: true },
  lollipops: { radius: 1, tint: 'none', capacity: 500, castShadow: false },
  gumdrops: { radius: 1.6, tint: 'none', capacity: 400, castShadow: true },
  marshmallows: { radius: 2, tint: 'none', capacity: 250, castShadow: true },
  gingerbread: { radius: 3.4, tint: 'none', capacity: 60, castShadow: true },
  caramelPond: { radius: 6, tint: 'none', capacity: 30, castShadow: true },
};

/**
 * Couleur des murs de chaque bâtiment : le défi « Où est… ? » les repeint (teinte par instance
 * calculée d'après elle, voir `repaintTint`). Immeubles : murs blancs, pastel par instance.
 */
const WALLS = {
  barn: PALETTE.tomato,
  farmhouse: PALETTE.cream,
  cabin: '#A0673A',
  chalet: '#B9773F',
  building: PALETTE.white,
  tallBuilding: PALETTE.white,
} as const satisfies Partial<Record<DecorKind, string>>;

/** Couleur des murs de ce bâtiment (blanc pour ce qui n'en est pas un). */
export const wallColor = (kind: DecorKind): string =>
  (WALLS as Partial<Record<DecorKind, string>>)[kind] ?? PALETTE.white;

const HALF_PI = Math.PI / 2;
const box = (w: number, h: number, d: number, r = 0.08, seg = 1) =>
  new RoundedBoxGeometry(w, h, d, seg, r);

/** Toit à deux pans (faîtage le long de X). */
function gableRoof(
  b: PartsBuilder,
  width: number,
  depth: number,
  y: number,
  color: ColorRepresentation,
  slope = 0.6,
): void {
  const half = depth / 2;
  const slab = half / Math.cos(slope) + 0.35;
  for (const side of [1, -1]) {
    b.add(box(width + 0.5, 0.22, slab, 0.06), color, {
      position: [0, y + (half / 2) * Math.tan(slope), (side * half) / 2],
      rotation: [side * slope, 0, 0],
    });
  }
}

/** Pierre des soubassements. */
const STONE = '#A5A2AB';
/** Soubassement : ce qui dépasse du sol au pied de l'objet, et ce qui s'y enfonce (m). */
const FOUNDATION_TOP = 0.35;
const FOUNDATION_DEPTH = 4;
const FOUNDATION_OVERHANG = 0.14;

/**
 * Soubassement d'un bâtiment (retour de recette) : sur une pente, le mur du bas ne reste plus
 * au-dessus du vide. Assez profond pour le coin le plus bas (mesuré : 3,1 m pour un chalet de
 * montagne, 1,7 m ailleurs ; testé par `foundations.test.ts`). Origine au pied du bâtiment.
 */
export function foundation(b: PartsBuilder, width: number, depth: number): void {
  const height = FOUNDATION_TOP + FOUNDATION_DEPTH;
  b.add(
    box(width + 2 * FOUNDATION_OVERHANG, height, depth + 2 * FOUNDATION_OVERHANG, 0.05),
    STONE,
    { position: [0, FOUNDATION_TOP - height / 2, 0] },
  );
}

/** Sable du sous-bassement de la tente : celui des creux des dunes. */
const TENT_SAND = '#E8AE50';
/** Demi-côté du sable au ras du sol (le cadre de bois fait ±1,95 m), puis à sa base (m). */
const TENT_SAND_TOP = 2.1;
const TENT_SAND_BOTTOM = 3;
const TENT_SAND_DEPTH = 2.5;

/**
 * La tente (maillage Blender) sur un tertre de sable (0.7 D4) : sur une dune, elle ne flotte
 * plus. Ses flancs s'évasent en descendant, comme un tas de sable ; le dessus affleure juste
 * au-dessus du sol, sous le cadre de bois.
 */
function tentOnSand(): BufferGeometry {
  const b = new PartsBuilder();
  // Cône à 4 faces tourné d'un huitième de tour : une base carrée ; rayons aux coins.
  const mound = new CylinderGeometry(
    TENT_SAND_TOP * Math.SQRT2,
    TENT_SAND_BOTTOM * Math.SQRT2,
    TENT_SAND_DEPTH,
    4,
  );
  mound.rotateY(Math.PI / 4);
  b.add(mound, TENT_SAND, { position: [0, 0.02 - TENT_SAND_DEPTH / 2, 0] });
  b.addBuilt(createTentGeometry());
  return b.build();
}

/** Pied rond prolongé sous terre (moulin, kiosque, fontaine, meule). */
function roundFooting(
  b: PartsBuilder,
  radius: number,
  depth: number,
  color: ColorRepresentation,
): void {
  b.add(new CylinderGeometry(radius, radius, depth, 14), color, {
    position: [0, -depth / 2, 0],
  });
}

/** Fenêtres sur les deux grandes faces d'une façade (le long de X). */
function windows(
  b: PartsBuilder,
  width: number,
  depth: number,
  floors: number,
  cols: number,
  floorHeight: number,
  color: ColorRepresentation,
): void {
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const x = -width / 2 + ((c + 0.5) * width) / cols;
      const y = 1.4 + f * floorHeight;
      for (const z of [depth / 2 + 0.02, -depth / 2 - 0.02]) {
        b.add(new BoxGeometry(0.9, 1.1, 0.06), color, { position: [x, y, z] }, { glow: 1 });
      }
    }
  }
}

const isDesertDecor = (kind: DecorKind): kind is DesertDecorKind =>
  (DESERT_DECOR_KINDS as readonly DecorKind[]).includes(kind);
const isCandyDecor = (kind: DecorKind): kind is CandyDecorKind =>
  (CANDY_DECOR_KINDS as readonly DecorKind[]).includes(kind);

export function createDecorGeometry(kind: DecorKind): BufferGeometry {
  if (kind === 'cactus') return createCactusGeometry();
  if (kind === 'oasis') return createOasisGeometry();
  if (kind === 'palm') return createPalmGeometry();
  if (kind === 'peppermint') return createPeppermintGeometry();
  if (kind === 'pineTree') return createPineTreeGeometry();
  if (kind === 'snowPine') return createSnowPineGeometry();
  if (kind === 'swirlLollipop') return createSwirlLollipopGeometry();
  if (kind === 'tent') return tentOnSand();
  const b = new PartsBuilder();
  if (isDesertDecor(kind)) {
    desertDecor(b, kind);
    return b.build();
  }
  if (isCandyDecor(kind)) {
    candyDecor(b, kind);
    return b.build();
  }
  switch (kind) {
    case 'roundTree':
      b.add(new CylinderGeometry(0.22, 0.3, 2.2, 8), PALETTE.woodDark, { position: [0, 1.1, 0] });
      b.add(new SphereGeometry(1.55, 12, 9), PALETTE.leaf, { position: [0, 3.25, 0] });
      break;
    case 'bush':
      b.add(new SphereGeometry(0.8, 10, 7), PALETTE.leaf, { position: [0, 0.55, 0] });
      b.add(new SphereGeometry(0.6, 10, 7), PALETTE.leaf, { position: [0.7, 0.4, 0.2] });
      b.add(new SphereGeometry(0.55, 10, 7), PALETTE.leaf, { position: [-0.6, 0.38, -0.2] });
      break;
    case 'fence':
      for (const x of [-1.9, 0, 1.9]) {
        b.add(box(0.16, 1.0, 0.16, 0.04), PALETTE.woodLight, { position: [x, 0.5, 0] });
      }
      for (const y of [0.42, 0.78]) {
        b.add(box(4.0, 0.12, 0.08, 0.03), PALETTE.cream, { position: [0, y, 0] });
      }
      break;
    case 'flowers': {
      const colors = [PALETTE.tomato, PALETTE.sun, PALETTE.violet, PALETTE.white, PALETTE.orange];
      const spots: readonly (readonly [number, number])[] = [
        [0, 0],
        [0.6, 0.3],
        [-0.5, 0.4],
        [0.2, -0.6],
        [-0.4, -0.4],
      ];
      spots.forEach(([x, z], i) => {
        b.add(new CylinderGeometry(0.03, 0.03, 0.45, 4), PALETTE.leaf, { position: [x, 0.22, z] });
        b.add(new SphereGeometry(0.18, 8, 6), colors[i % colors.length] as string, {
          position: [x, 0.5, z],
        });
      });
      break;
    }
    case 'haystack':
      roundFooting(b, 1.15, 1, PALETTE.sun);
      b.add(new CylinderGeometry(1.1, 1.15, 1.2, 14), PALETTE.sun, { position: [0, 0.6, 0] });
      b.add(new SphereGeometry(1.1, 14, 6, 0, Math.PI * 2, 0, HALF_PI), PALETTE.sun, {
        position: [0, 1.2, 0],
        scale: [1, 0.6, 1],
      });
      break;
    case 'barn':
      foundation(b, 6, 4.6);
      b.add(box(6, 3.6, 4.6, 0.12, 2), WALLS.barn, { position: [0, 1.8, 0] });
      gableRoof(b, 6, 4.6, 3.6, '#7A2E2E');
      b.add(box(0.15, 2.2, 1.8, 0.04), PALETTE.white, { position: [3.02, 1.1, 0] });
      b.add(box(0.12, 1.8, 0.12, 0.02), PALETTE.white, {
        position: [3.05, 1.1, 0],
        rotation: [0.68, 0, 0],
      });
      break;
    case 'farmhouse':
      foundation(b, 4.6, 3.6);
      b.add(box(4.6, 3, 3.6, 0.1, 2), WALLS.farmhouse, { position: [0, 1.5, 0] });
      gableRoof(b, 4.6, 3.6, 3, PALETTE.tomato);
      windows(b, 4.6, 3.6, 1, 2, 1.4, PALETTE.window);
      b.add(box(0.6, 1.4, 0.6, 0.05), PALETTE.woodDark, { position: [1.3, 4.1, -0.6] });
      break;
    case 'windmill':
      roundFooting(b, 1.7, 1, PALETTE.cream);
      b.add(new CylinderGeometry(1.1, 1.7, 6, 12), PALETTE.cream, { position: [0, 3, 0] });
      b.add(new ConeGeometry(1.4, 1.6, 12), PALETTE.tomato, { position: [0, 6.8, 0] });
      for (let i = 0; i < 4; i++) {
        b.add(box(0.3, 4.2, 0.12, 0.04), PALETTE.woodLight, {
          position: [1.5, 5.6, 0],
          rotation: [(i * Math.PI) / 2 + 0.3, 0, 0],
        });
      }
      break;
    case 'scarecrow':
      b.add(new CylinderGeometry(0.06, 0.06, 2, 6), PALETTE.woodDark, { position: [0, 1, 0] });
      b.add(box(0.2, 0.2, 1.6, 0.05), PALETTE.orange, { position: [0, 1.45, 0] });
      b.add(box(0.45, 0.7, 0.55, 0.1), PALETTE.orange, { position: [0, 1.3, 0] });
      b.add(new SphereGeometry(0.25, 10, 8), PALETTE.sun, { position: [0, 2, 0] });
      b.add(new ConeGeometry(0.45, 0.35, 10), PALETTE.woodLight, { position: [0, 2.3, 0] });
      break;
    case 'mushroom':
      b.add(new CylinderGeometry(0.35, 0.45, 1.4, 10), PALETTE.cream, { position: [0, 0.7, 0] });
      b.add(new SphereGeometry(1.3, 14, 8, 0, Math.PI * 2, 0, HALF_PI), PALETTE.tomato, {
        position: [0, 1.3, 0],
        scale: [1, 0.7, 1],
      });
      for (const [x, z] of [
        [0.5, 0.4],
        [-0.6, 0.2],
        [0.1, -0.7],
        [-0.2, 0.75],
      ] as const) {
        b.add(new SphereGeometry(0.16, 8, 6), PALETTE.white, { position: [x, 2.05, z] });
      }
      break;
    case 'mossRock':
      b.add(new IcosahedronGeometry(1.4, 0), '#8C8A93', {
        position: [0, 0.8, 0],
        scale: [1, 0.7, 1],
      });
      b.add(new IcosahedronGeometry(1.1, 0), PALETTE.leaf, {
        position: [0, 1.25, 0],
        scale: [1, 0.35, 1],
      });
      break;
    case 'cabin':
      foundation(b, 4, 3.2);
      b.add(box(4, 2.6, 3.2, 0.12, 2), WALLS.cabin, { position: [0, 1.3, 0] });
      gableRoof(b, 4, 3.2, 2.6, '#5B3A22');
      b.add(box(0.12, 1.6, 0.9, 0.03), PALETTE.woodDark, { position: [2.02, 0.8, 0] });
      windows(b, 4, 3.2, 1, 2, 1.4, PALETTE.window);
      break;
    case 'rock':
      b.add(new IcosahedronGeometry(1.8, 0), '#9A98A3', {
        position: [0, 0.9, 0],
        scale: [1, 0.65, 0.9],
      });
      b.add(new IcosahedronGeometry(0.9, 0), '#B6B4BE', { position: [1.3, 0.5, 0.6] });
      break;
    case 'chalet':
      foundation(b, 5, 4);
      b.add(box(5, 3.2, 4, 0.12, 2), WALLS.chalet, { position: [0, 1.6, 0] });
      gableRoof(b, 5.4, 4.6, 3.2, PALETTE.white, 0.45);
      windows(b, 5, 4, 1, 3, 1.4, PALETTE.window);
      b.add(box(5.2, 0.15, 0.9, 0.03), PALETTE.woodDark, { position: [0, 2.2, 2.4] });
      break;
    case 'building':
      foundation(b, 6, 6);
      // Murs blancs : la couleur pastel vient de la teinte par instance.
      b.add(box(6, 7, 6, 0.15, 2), WALLS.building, { position: [0, 3.5, 0] });
      windows(b, 6, 6, 2, 3, 2.6, '#3B5A86');
      b.add(box(6.4, 0.4, 6.4, 0.1), PALETTE.cream, { position: [0, 7.2, 0] });
      b.add(box(0.15, 1.8, 1.2, 0.04), PALETTE.woodDark, { position: [3.02, 0.9, 0] });
      break;
    case 'tallBuilding':
      foundation(b, 6.5, 6.5);
      b.add(box(6.5, 13, 6.5, 0.15, 2), WALLS.tallBuilding, { position: [0, 6.5, 0] });
      windows(b, 6.5, 6.5, 4, 3, 2.8, '#3B5A86');
      b.add(box(7, 0.5, 7, 0.1), PALETTE.cream, { position: [0, 13.25, 0] });
      break;
    case 'lamppost':
      b.add(new CylinderGeometry(0.08, 0.1, 3.4, 6), PALETTE.charcoal, { position: [0, 1.7, 0] });
      b.add(new SphereGeometry(0.3, 10, 8), '#FFF1B8', { position: [0, 3.5, 0] }, { glow: 1 });
      break;
    case 'fountain':
      roundFooting(b, 2.5, 0.6, '#C9C4CF');
      b.add(new CylinderGeometry(2.3, 2.5, 0.7, 20), '#C9C4CF', { position: [0, 0.35, 0] });
      b.add(new CylinderGeometry(2.05, 2.05, 0.05, 20), PALETTE.sky, { position: [0, 0.68, 0] });
      b.add(new CylinderGeometry(0.25, 0.35, 1.6, 10), '#C9C4CF', { position: [0, 1.3, 0] });
      b.add(new SphereGeometry(0.8, 12, 6, 0, Math.PI * 2, HALF_PI, HALF_PI), '#C9C4CF', {
        position: [0, 2.3, 0],
      });
      break;
    case 'kiosk':
      roundFooting(b, 2.6, 0.6, PALETTE.cream);
      b.add(new CylinderGeometry(2.6, 2.6, 0.4, 8), PALETTE.cream, { position: [0, 0.2, 0] });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        b.add(new CylinderGeometry(0.1, 0.1, 2.6, 6), PALETTE.white, {
          position: [Math.cos(a) * 2.2, 1.7, Math.sin(a) * 2.2],
        });
      }
      b.add(new ConeGeometry(3, 1.8, 8), PALETTE.tomato, { position: [0, 3.9, 0] });
      b.add(new SphereGeometry(0.25, 8, 6), PALETTE.sun, { position: [0, 4.9, 0] });
      break;
    case 'crane':
      b.add(box(0.9, 18, 0.9, 0.05), PALETTE.sun, { position: [0, 9, 0] });
      b.add(box(14, 0.7, 0.7, 0.05), PALETTE.sun, { position: [3.5, 17.6, 0] });
      b.add(box(2, 1.2, 1.4, 0.08), PALETTE.charcoal, { position: [-3, 17.2, 0] });
      b.add(box(1.4, 1.4, 1.4, 0.08), PALETTE.sky, { position: [0, 16.6, 0] });
      b.add(new CylinderGeometry(0.03, 0.03, 8, 4), PALETTE.charcoal, { position: [9, 13.4, 0] });
      b.add(box(1.2, 0.5, 1.2, 0.05), PALETTE.tomato, { position: [9, 9.2, 0] });
      break;
  }
  return b.build();
}
