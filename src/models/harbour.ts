import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from 'three';
import { FEATURE_LENGTH } from '../track/PieceCatalog';
import { HARBOUR_WALL, JETTY_END, JETTY_X, QUAY_WIDTH } from '../world/harbour';
import { PartsBuilder } from './PartsBuilder';

/** Pavés de pierre gris-beige (plus chauds, on les prenait pour un parquet). */
const PAVING = '#D6D2C8';
const PAVING_ALT = '#C2BCAF';
const STONE = '#D8CDB8';
const BLOCK = '#B9AE99';
const BLOCK_ALT = '#A79D89';
const CAP = '#ECE3D0';
const IRON = '#3E4552';
const RED = '#E8453C';
const WHITE = '#F7F3EA';
const LAMP = '#FFE58A';
const CRATE = '#C88B4A';
const BARREL = '#8E5B2E';
const HUT = '#4A90D9';
const ROOF = '#F2EEE6';

/** Dessus du quai, juste au-dessus du sol (qui passe 2 cm sous la planche de voie). */
const TOP = 0.06;
/** Le mur et la jetée descendent jusque-là : sous le fond, même quand la voie arrive haut. */
const DEEP = -7;
/** Pied du phare, au bout de la jetée. */
const LIGHT_X = (JETTY_X[0] + JETTY_X[1]) / 2;

/** Bloc posé par ses bornes (x0..x1, y0..y1, z0..z1). */
function block(
  b: PartsBuilder,
  color: string,
  [x0, x1]: readonly [number, number],
  [y0, y1]: readonly [number, number],
  [z0, z1]: readonly [number, number],
): void {
  b.add(new BoxGeometry(x1 - x0, y1 - y0, z1 - z0), color, {
    position: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2],
  });
}

/** Quai pavé côté terre (dalles de 4 m en damier) et bande de quai côté mer. */
function quays(b: PartsBuilder, L: number): void {
  const rows = Math.round((QUAY_WIDTH - 1.2) / 3.6);
  const depth = (QUAY_WIDTH - 1.2) / rows;
  for (let i = 0; i < L / 4; i++) {
    for (let j = 0; j < rows; j++) {
      const z1 = -1.2 - j * depth;
      block(
        b,
        (i + j) % 2 ? PAVING_ALT : PAVING,
        [i * 4, i * 4 + 4],
        [-0.3, TOP],
        [z1 - depth, z1],
      );
    }
  }
  block(b, STONE, [0, L], [-0.3, TOP], [1.2, HARBOUR_WALL - 0.6]);
}

/** Le mur, en gros blocs de deux teintes, sa margelle et les bittes d'amarrage. */
function wall(b: PartsBuilder, L: number): void {
  for (let i = 0; i < L / 4; i++) {
    block(
      b,
      i % 2 ? BLOCK_ALT : BLOCK,
      [i * 4, i * 4 + 4],
      [DEEP, TOP],
      [HARBOUR_WALL - 0.6, HARBOUR_WALL],
    );
  }
  block(b, CAP, [0, L], [TOP, TOP + 0.14], [HARBOUR_WALL - 0.7, HARBOUR_WALL + 0.05]);
  for (let x = 4; x < L; x += 8) {
    b.add(new CylinderGeometry(0.2, 0.24, 0.5, 10), IRON, {
      position: [x, TOP + 0.39, HARBOUR_WALL - 0.35],
    });
    b.add(new SphereGeometry(0.27, 10, 6), IRON, {
      position: [x, TOP + 0.66, HARBOUR_WALL - 0.35],
    });
  }
}

/** La jetée de pierre vers le large, jusqu'à la plate-forme du phare. */
function jetty(b: PartsBuilder): void {
  const [x0, x1] = JETTY_X;
  block(b, STONE, [x0, x1], [DEEP, TOP], [HARBOUR_WALL, JETTY_END - 1]);
  block(b, CAP, [x0 - 0.1, x0 + 0.3], [TOP, TOP + 0.14], [HARBOUR_WALL, JETTY_END - 1]);
  block(b, CAP, [x1 - 0.3, x1 + 0.1], [TOP, TOP + 0.14], [HARBOUR_WALL, JETTY_END - 1]);
}

/**
 * Le phare rayé rouge et blanc (≈ 11 m) sur sa plate-forme ronde, centré en (cx, cz) : quatre
 * bandes, la porte (vers −z), la galerie, la lanterne qui s'allume la nuit (`glow`), le toit
 * rouge. La plate-forme descend jusqu'à `deep`.
 */
function lighthouse(b: PartsBuilder, cx: number, cz: number, deep: number): void {
  b.add(new CylinderGeometry(3, 3, TOP - deep, 20), STONE, {
    position: [cx, (TOP + deep) / 2, cz],
  });
  b.add(new CylinderGeometry(3.1, 3.1, 0.14, 20), CAP, { position: [cx, TOP + 0.07, cz] });
  const base = TOP + 0.14;
  const band = 2;
  for (let i = 0; i < 4; i++) {
    const r0 = 1.5 - i * 0.12;
    b.add(new CylinderGeometry(r0 - 0.12, r0, band, 18), i % 2 ? WHITE : RED, {
      position: [cx, base + band * (i + 0.5), cz],
    });
  }
  const top = base + 4 * band;
  b.add(new BoxGeometry(0.9, 1.5, 0.3), IRON, { position: [cx, base + 0.75, cz - 1.42] });
  b.add(new CylinderGeometry(1.6, 1.6, 0.25, 18), IRON, { position: [cx, top + 0.12, cz] });
  b.add(
    new CylinderGeometry(0.85, 0.85, 1.3, 14),
    LAMP,
    { position: [cx, top + 0.9, cz] },
    { glow: 1 },
  );
  b.add(new ConeGeometry(1.15, 1.1, 14), RED, { position: [cx, top + 2.1, cz] });
  b.add(new SphereGeometry(0.22, 10, 6), IRON, { position: [cx, top + 2.75, cz] });
}

/** Le phare seul, sur sa plate-forme centrée à l'origine (autocollant du port). */
export function createLighthouse(deep = -1.5): BufferGeometry {
  const b = new PartsBuilder();
  lighthouse(b, 0, 0, deep);
  return b.build();
}

/** Sur le quai : caisses, tonneaux, bouée, deux lampadaires et la cabane du port. */
function props(b: PartsBuilder): void {
  block(b, CRATE, [8, 9.2], [TOP, TOP + 1.2], [-7.2, -6]);
  block(b, CRATE, [9.4, 10.6], [TOP, TOP + 1.2], [-7.2, -6]);
  block(b, CRATE, [8.7, 9.9], [TOP + 1.2, TOP + 2.4], [-7.2, -6]);
  for (const [x, z] of [
    [17, -5.5],
    [18.1, -6.2],
  ] as const) {
    b.add(new CylinderGeometry(0.5, 0.5, 1.1, 12), BARREL, { position: [x, TOP + 0.55, z] });
    b.add(new CylinderGeometry(0.53, 0.53, 0.1, 12), IRON, { position: [x, TOP + 0.85, z] });
  }
  // Bouée rouge et blanche sur son poteau.
  b.add(new BoxGeometry(0.16, 1.6, 0.16), WHITE, { position: [24, TOP + 0.8, -2.6] });
  for (let i = 0; i < 4; i++) {
    b.add(new TorusGeometry(0.45, 0.12, 8, 6, Math.PI / 2), i % 2 ? WHITE : RED, {
      position: [24, TOP + 1.25, -2.48],
      rotation: [0, 0, (i * Math.PI) / 2],
    });
  }
  for (const x of [4, 44]) {
    b.add(new CylinderGeometry(0.09, 0.12, 3.2, 8), IRON, { position: [x, TOP + 1.6, -3] });
    b.add(new SphereGeometry(0.32, 10, 8), LAMP, { position: [x, TOP + 3.35, -3] }, { glow: 1 });
  }
  // La cabane du port, bleue, toit blanc.
  block(b, HUT, [37, 41], [TOP, TOP + 2.6], [-10.5, -7.5]);
  b.add(new ConeGeometry(3.1, 1.4, 4, 1), ROOF, {
    position: [39, TOP + 3.3, -9],
    rotation: [0, Math.PI / 4, 0],
    scale: [1, 1, 0.78],
  });
  block(b, IRON, [38.4, 39.6], [TOP, TOP + 1.8], [-7.55, -7.4]);
  block(b, LAMP, [39.9, 40.7], [TOP + 1.2, TOP + 1.9], [-7.52, -7.42]);
}

/**
 * Le port (addendum 0.4, jalon D) : 48 m le long de la voie. Repère des pièces (`features.ts`) :
 * x le long de la voie, y depuis le dessous de la planche de voie, z vers la mer (`FeatureView`
 * le retourne quand la mer est à gauche). Les bateaux amarrés sont des agents (ils flottent à la
 * hauteur de l'eau, quelle que soit celle de la voie).
 */
export function createHarbour(L = FEATURE_LENGTH.harbour): BufferGeometry {
  const b = new PartsBuilder();
  quays(b, L);
  wall(b, L);
  jetty(b);
  lighthouse(b, LIGHT_X, JETTY_END, DEEP);
  props(b);
  return b.build();
}
