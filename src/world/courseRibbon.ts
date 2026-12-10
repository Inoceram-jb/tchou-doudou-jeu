import { BufferAttribute, BufferGeometry, Color } from 'three';
import { PALETTE } from '../models/palette';
import { BIOMES, type BiomeId } from './biomeIds';
import { BIOME_DEFS } from './biomes';
import type { Course } from './featureCourses';

/** Points au plus par tracé (2 × 300 m / 3 m + le milieu : une rivière va loin), avec une marge. */
export const MAX_COURSE_POINTS = 208;
/** Bandes en travers : bord gauche, ligne médiane, bord droit. */
const LANES = 3;
const VERTS = (MAX_COURSE_POINTS - 1) * LANES * 6;
/** Route posée juste au-dessus du sol ; l'eau, au-dessus du fond de la rivière. */
export const ROAD_LIFT = 0.1;
export const WATER_LIFT = 0.4;
const CENTER_HALF = 0.12;

const ASPHALT = new Color(PALETTE.charcoal);
const DASH = new Color(PALETTE.white);
const WATER = new Color('#5DB8F0');
const WATER_EDGE = new Color('#8FD3F7');
/** Le fil du milieu de la rivière, un peu plus sombre que le reste (comme l'eau bleue). */
const MIDDLE_DARKEN = 0.7;

/**
 * Fil du milieu et bords (presque toute la largeur) de la rivière de chaque biome : bleue, ou
 * de sa couleur (`waterColor`).
 */
const RIVERS = Object.fromEntries(
  BIOMES.map((id) => {
    const hex = BIOME_DEFS[id].waterColor;
    if (!hex) return [id, { middle: WATER, edge: WATER_EDGE }];
    const edge = new Color(hex);
    return [id, { middle: edge.clone().multiplyScalar(MIDDLE_DARKEN), edge }];
  }),
) as Readonly<Record<BiomeId, { readonly middle: Color; readonly edge: Color }>>;

export function createRibbonGeometry(): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(VERTS * 3), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(VERTS * 3), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(VERTS * 3), 3));
  g.setDrawRange(0, 0);
  return g;
}

/**
 * Remplit le ruban d'une route (posée sur le relief, pointillés au milieu) ou d'une rivière
 * (surface plate en travers, au-dessus du fond). Coordonnées relatives à (`anchorX`, `anchorZ`).
 * `height(x, z)` : hauteur du sol (absolue). Appelé à la pose d'une pièce : les tampons préalloués
 * sont réécrits, jamais réalloués.
 */
export function fillRibbon(
  g: BufferGeometry,
  c: Course,
  anchorX: number,
  anchorZ: number,
  height: (x: number, z: number) => number,
): void {
  const pos = g.getAttribute('position') as BufferAttribute;
  const nor = g.getAttribute('normal') as BufferAttribute;
  const col = g.getAttribute('color') as BufferAttribute;
  const n = Math.min(c.xs.length, MAX_COURSE_POINTS);
  const road = c.kind === 'road';
  const river = RIVERS[c.segment.biome];
  // Bords du ruban au point i : sa demi-largeur là (une rivière s'élargit en lac à ses bouts,
  // puis se ferme en pointe ; la ligne médiane ne dépasse jamais les bords).
  const offsetsAt = (i: number): readonly [number, number, number, number] => {
    const hw = c.widths[i] as number;
    const mid = Math.min(CENTER_HALF, hw);
    return [-hw, -mid, mid, hw];
  };
  let v = 0;
  const put = (x: number, y: number, z: number, color: Color): void => {
    pos.setXYZ(v, x - anchorX, y, z - anchorZ);
    nor.setXYZ(v, 0, 1, 0);
    col.setXYZ(v, color.r, color.g, color.b);
    v++;
  };
  // Normale horizontale (côté gauche du sens de parcours) au point i.
  const side = (i: number): [number, number] => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const dx = (c.xs[b] as number) - (c.xs[a] as number);
    const dz = (c.zs[b] as number) - (c.zs[a] as number);
    const len = Math.hypot(dx, dz) || 1;
    return [-dz / len, dx / len];
  };
  for (let i = 0; i + 1 < n; i++) {
    const [ax, az] = side(i);
    const [bx, bz] = side(i + 1);
    const x0 = c.xs[i] as number;
    const z0 = c.zs[i] as number;
    const x1 = c.xs[i + 1] as number;
    const z1 = c.zs[i + 1] as number;
    const w0 = road ? 0 : height(x0, z0) + WATER_LIFT;
    const w1 = road ? 0 : height(x1, z1) + WATER_LIFT;
    const from = offsetsAt(i);
    const to = offsetsAt(i + 1);
    for (let lane = 0; lane < LANES; lane++) {
      const color = road
        ? lane === 1 && i % 2 === 0
          ? DASH
          : ASPHALT
        : lane === 1
          ? river.middle
          : river.edge;
      const a0 = from[lane] as number;
      const a1 = from[lane + 1] as number;
      const b0 = to[lane] as number;
      const b1 = to[lane + 1] as number;
      const p = [
        [x0 + ax * a0, z0 + az * a0, w0],
        [x0 + ax * a1, z0 + az * a1, w0],
        [x1 + bx * b0, z1 + bz * b0, w1],
        [x1 + bx * b1, z1 + bz * b1, w1],
      ] as const;
      const y = (k: number): number => {
        const q = p[k] as readonly [number, number, number];
        return road ? height(q[0], q[1]) + ROAD_LIFT : q[2];
      };
      // Deux triangles, face vers le haut.
      for (const k of [0, 1, 2, 1, 3, 2]) {
        const q = p[k] as readonly [number, number, number];
        put(q[0], y(k), q[1], color);
      }
    }
  }
  g.setDrawRange(0, v);
  pos.needsUpdate = true;
  nor.needsUpdate = true;
  col.needsUpdate = true;
  g.computeBoundingSphere();
}
