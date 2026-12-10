import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  type BufferGeometry,
  type ColorRepresentation,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { person } from './animals';
import { BASE_COLORS, PALETTE } from './palette';
import { PartsBuilder } from './PartsBuilder';

/**
 * Gare jouet (GDD §5.8). Repère local : +X le long de la voie, la voie en z = 0, la gare du
 * côté −Z (quai puis bâtiment), façades tournées vers la voie (+Z). Origine à la hauteur de la
 * voie (le sol de l'esplanade est juste dessous).
 */
export const STATION_LAYOUT = {
  platformLength: 36,
  /** Bord du quai côté voie, et profondeur du quai (m). */
  platformEdge: 1.35,
  platformDepth: 3,
  platformTop: 0.5,
  /** Façade du bâtiment (côté voie) et sa profondeur. */
  buildingFront: -7,
  buildingDepth: 4.2,
  buildingWidth: 9,
  wallHeight: 3.4,
  /** Fronton : centre (hauteur) et tailles du panneau de lettre ou du prénom. */
  pedimentY: 5,
  letterPanel: 2.6,
  namePanel: [7.6, 2.3] as const,
} as const;

const L = STATION_LAYOUT;
const box = (w: number, h: number, d: number, r = 0.08, seg = 1) =>
  new RoundedBoxGeometry(w, h, d, seg, r);
const platformZ = -(L.platformEdge + L.platformDepth / 2);
const buildingZ = L.buildingFront - L.buildingDepth / 2;

/** Quai, marquise, bancs ; fanions et mâts pour la Gare de {prénom}. */
export function createStationPlatform(named: boolean): BufferGeometry {
  const b = new PartsBuilder();
  const top = L.platformTop;
  b.add(box(L.platformLength, 1.2, L.platformDepth, 0.12), '#D9CDB8', {
    position: [0, top - 0.6, platformZ],
  });
  // Bande jaune au bord du quai.
  b.add(new BoxGeometry(L.platformLength - 0.4, 0.04, 0.3), PALETTE.sun, {
    position: [0, top + 0.02, -L.platformEdge - 0.25],
  });
  // Esplanade entre le quai et le bâtiment, jusque sous lui.
  const back = L.buildingFront - L.buildingDepth - 0.8;
  const near = -L.platformEdge - L.platformDepth + 0.05;
  b.add(box(L.buildingWidth + 4, 1, near - back, 0.1), '#CDBFA6', {
    position: [0, top - 0.54, (near + back) / 2],
  });
  // Marquise sur poteaux, au fond du quai : les passagers attendent devant, bien visibles
  // depuis la caméra de poursuite.
  const rear = platformZ - L.platformDepth / 2;
  for (const x of [-5, 5]) {
    b.add(new CylinderGeometry(0.1, 0.1, 3, 8), PALETTE.woodDark, {
      position: [x, top + 1.5, rear + 0.35],
    });
  }
  b.add(box(12.5, 0.24, 1.7, 0.08), PALETTE.tomato, {
    position: [0, top + 3.05, rear + 0.75],
    rotation: [-0.15, 0, 0],
  });
  // Bancs.
  for (const x of [-9, 9]) {
    b.add(box(2, 0.12, 0.6, 0.04), PALETTE.woodLight, {
      position: [x, top + 0.45, platformZ - 0.9],
    });
    b.add(box(2, 0.5, 0.1, 0.03), PALETTE.woodLight, {
      position: [x, top + 0.75, platformZ - 1.2],
    });
  }
  if (named) bunting(b, top);
  return b.build();
}

/** Fanions aux 6 couleurs, tendus le long du quai entre deux mâts. */
function bunting(b: PartsBuilder, top: number): void {
  const z = -L.platformEdge - 0.6;
  const half = L.platformLength / 2 - 0.5;
  for (const x of [-half, half]) {
    b.add(new CylinderGeometry(0.07, 0.07, 3.6, 6), PALETTE.white, { position: [x, top + 1.8, z] });
    b.add(new SphereGeometry(0.16, 8, 6), PALETTE.sun, { position: [x, top + 3.65, z] });
  }
  b.add(new CylinderGeometry(0.02, 0.02, half * 2, 4), PALETTE.charcoal, {
    position: [0, top + 3.45, z],
    rotation: [0, 0, Math.PI / 2],
  });
  let i = 0;
  for (let x = -half + 0.8; x <= half - 0.6; x += 1.1, i++) {
    const color = PALETTE[BASE_COLORS[i % BASE_COLORS.length] as (typeof BASE_COLORS)[number]];
    // Triangle pointe en bas : cône à 3 pans aplati.
    b.add(new ConeGeometry(0.32, 0.6, 3), color, {
      position: [x, top + 3.12, z],
      rotation: [Math.PI, 0, 0],
      scale: [1, 1, 0.15],
    });
  }
}

/** Bâtiment de gare : murs crème, toit à deux pans, porte et fenêtres, cadre du fronton. */
export function createStationBuilding(named: boolean, roof: ColorRepresentation): BufferGeometry {
  const b = new PartsBuilder();
  const top = L.platformTop;
  const w = L.buildingWidth;
  b.add(box(w, L.wallHeight, L.buildingDepth, 0.12, 2), PALETTE.cream, {
    position: [0, top + L.wallHeight / 2, buildingZ],
  });
  // Toit à deux pans (faîtage le long de X).
  const half = L.buildingDepth / 2;
  const slope = 0.55;
  for (const side of [1, -1]) {
    b.add(box(w + 0.6, 0.24, half / Math.cos(slope) + 0.45, 0.06), roof, {
      position: [
        0,
        top + L.wallHeight + (half / 2) * Math.tan(slope),
        buildingZ + (side * half) / 2,
      ],
      rotation: [side * slope, 0, 0],
    });
  }
  // Porte et fenêtres sur la façade côté voie.
  const front = L.buildingFront + 0.04;
  b.add(box(1.5, 2.3, 0.12, 0.04), PALETTE.woodDark, { position: [0, top + 1.15, front] });
  for (const x of [-2.8, 2.8]) {
    b.add(
      new BoxGeometry(1.3, 1.2, 0.08),
      PALETTE.window,
      { position: [x, top + 1.9, front] },
      { glow: 1 },
    );
  }
  // Cadre du fronton (le panneau de lettre ou de prénom est posé devant).
  const [pw, ph] = named
    ? [L.namePanel[0] + 0.5, L.namePanel[1] + 0.5]
    : [L.letterPanel + 0.5, L.letterPanel + 0.5];
  b.add(box(pw, ph, 0.3, 0.14), named ? PALETTE.violet : PALETTE.sun, {
    position: [0, top + L.pedimentY, L.buildingFront + 0.05],
  });
  // Petite horloge au-dessus de la porte.
  b.add(new CylinderGeometry(0.45, 0.45, 0.1, 16), PALETTE.white, {
    position: [0, top + 2.85, front + 0.05],
    rotation: [Math.PI / 2, 0, 0],
  });
  b.add(new BoxGeometry(0.06, 0.34, 0.04), PALETTE.ink, {
    position: [0, top + 2.95, front + 0.12],
  });
  b.add(new BoxGeometry(0.26, 0.06, 0.04), PALETTE.ink, {
    position: [0.1, top + 2.85, front + 0.12],
  });
  return b.build();
}

const JACKET = '#2B3A67';

/**
 * Bras droit du chef de gare, à part pour lever son drapeau : repère du chef (regard vers +X),
 * épaule du côté +Z, longueur jusqu'à la main.
 */
export const MASTER_ARM = {
  shoulder: [0, 1.02, 0.27] as [number, number, number],
  length: 0.5,
} as const;

/** Silhouette du drapeau depuis la main (y, z) : bas et haut de la hampe, coins de la toile. */
export const FLAG_OUTLINE: readonly (readonly [number, number])[] = [
  [-0.12, 0],
  [0.9, 0],
  [0.47, 0.62],
  [0.89, 0.62],
];

/** Chef de gare : veste et casquette bleu nuit (bras droit et drapeau à part, pour l'agiter). */
export function createStationMaster(): BufferGeometry {
  const b = new PartsBuilder();
  person(b, 1, PALETTE.woodDark, [-0.27]);
  b.add(box(0.4, 0.62, 0.46, 0.13), JACKET, { position: [0, 0.8, 0] });
  // Manche du bras gauche, et sa main.
  b.add(new CylinderGeometry(0.075, 0.075, 0.45, 8), JACKET, {
    position: [0, 0.82, -0.27],
    rotation: [0.2, 0, 0],
  });
  b.add(new SphereGeometry(0.07, 8, 6), PALETTE.skin, { position: [0, 0.59, -0.32] });
  b.add(new CylinderGeometry(0.21, 0.23, 0.16, 14), JACKET, { position: [0, 1.52, 0] });
  b.add(box(0.2, 0.04, 0.3, 0.02), PALETTE.ink, { position: [0.16, 1.45, 0] });
  return b.build();
}

/** Bras droit du chef de gare : origine à l'épaule, le bras pend vers −Y, la main au bout. */
export function createStationArm(): BufferGeometry {
  const b = new PartsBuilder();
  const hand = MASTER_ARM.length;
  b.add(new CylinderGeometry(0.075, 0.075, hand - 0.05, 8), JACKET, {
    position: [0, -(hand - 0.05) / 2, 0],
  });
  b.add(new SphereGeometry(0.075, 8, 6), PALETTE.skin, { position: [0, -hand, 0] });
  return b.build();
}

/** Drapeau du chef de gare : origine dans sa main, la hampe dépasse un peu dessous. */
export function createStationFlag(): BufferGeometry {
  const b = new PartsBuilder();
  b.add(new CylinderGeometry(0.03, 0.03, 1.02, 6), PALETTE.woodDark, { position: [0, 0.39, 0] });
  b.add(new BoxGeometry(0.03, 0.42, 0.6), PALETTE.tomato, { position: [0, 0.68, 0.32] });
  return b.build();
}
