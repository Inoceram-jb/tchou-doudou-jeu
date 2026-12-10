import {
  BoxGeometry,
  CylinderGeometry,
  QuadraticBezierCurve3,
  SphereGeometry,
  TubeGeometry,
  Vector3,
  type BufferGeometry,
} from 'three';
import { FEATURE_LENGTH } from '../track/PieceCatalog';
import { PartsBuilder } from './PartsBuilder';

const PLANK = '#A8693A';
const PLANK_ALT = '#93592F';
const BEAM = '#7A4A24';
const PILE = '#6E4322';
const POST = '#9A6236';
const ROPE = '#EBCF97';

/** Garde-corps : poteaux tous les 4 m, corde qui pend entre eux. */
const POST_STEP = 4;
const POST_Z = 1.9;
const ROPE_TOP = 0.95;
/** Creux de la corde au milieu d'une travée. */
const ROPE_LOW = 0.55;

function rope(
  b: PartsBuilder,
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  z: number,
): void {
  const curve = new QuadraticBezierCurve3(
    new Vector3(x0, y0, z),
    new Vector3(cx, cy, z),
    new Vector3(x1, y1, z),
  );
  b.add(new TubeGeometry(curve, 8, 0.05, 5), ROPE);
}

/**
 * Pont de mer (addendum 0.4, jalon C) : une jetée de bois de 48 m, raboutable. Planches en
 * travers, longerons, pieux qui plongent dans l'eau, poteaux et corde qui pend. Repère des pièces
 * (`features.ts`) : x le long de la voie, y depuis le dessous de la planche de voie.
 *
 * Les pieux (x = 4, 12… 44) et les poteaux (x = 2, 6… 46) évitent les bouts : deux pièces
 * raboutées ne se superposent nulle part. La corde du bout descend jusqu'à son creux en x = 0 et
 * x = 48 : celle de la pièce suivante remonte, la travée de la jointure pend comme les autres.
 */
export function createSeaBridge(L = FEATURE_LENGTH.seaBridge, pileDepth = 14): BufferGeometry {
  const b = new PartsBuilder();
  // Planches en travers, deux teintes en alternance.
  const plank = 0.55;
  const count = Math.round(L / 0.62);
  const pitch = L / count;
  for (let i = 0; i < count; i++) {
    b.add(new BoxGeometry(plank, 0.2, 4.1), i % 2 ? PLANK_ALT : PLANK, {
      position: [(i + 0.5) * pitch, -0.1, 0],
    });
  }
  for (const z of [-1.35, 1.35]) {
    b.add(new BoxGeometry(L, 0.32, 0.3), BEAM, { position: [L / 2, -0.36, z] });
  }
  // Pieux par paires, avec leur traverse.
  for (let x = 4; x < L; x += 8) {
    for (const z of [-1.6, 1.6]) {
      b.add(new CylinderGeometry(0.2, 0.22, pileDepth, 8), PILE, {
        position: [x, -0.3 - pileDepth / 2, z],
      });
    }
    b.add(new BoxGeometry(0.32, 0.3, 3.6), BEAM, { position: [x, -0.62, 0] });
  }
  for (const side of [-1, 1]) {
    const z = side * POST_Z;
    for (let x = POST_STEP / 2; x < L; x += POST_STEP) {
      b.add(new BoxGeometry(0.2, 1.15, 0.2), POST, { position: [x, 0.47, z] });
      b.add(new SphereGeometry(0.13, 8, 6), POST, { position: [x, 1.07, z] });
      if (x + POST_STEP < L) {
        rope(
          b,
          x,
          ROPE_TOP,
          x + POST_STEP / 2,
          2 * ROPE_LOW - ROPE_TOP,
          x + POST_STEP,
          ROPE_TOP,
          z,
        );
      }
    }
    // Demi-travées des bouts, jusqu'au creux de la corde.
    const half = POST_STEP / 2;
    rope(b, 0, ROPE_LOW, half / 2, ROPE_LOW, half, ROPE_TOP, z);
    rope(b, L - half, ROPE_TOP, L - half / 2, ROPE_LOW, L, ROPE_LOW, z);
  }
  return b.build();
}
