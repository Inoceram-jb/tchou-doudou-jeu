import { BufferAttribute, BufferGeometry, Color, Sphere } from 'three';
import { BASE_COLORS, PALETTE } from '../models/palette';
import { newPose, type Segment } from './segments';

/**
 * Section de la voie en bois clair (GDD §5.2) : une planche aux bords arrondis creusée de
 * deux rainures. Coordonnées (u latéral, positif à gauche ; v vertical), en mètres.
 */
const PROFILE: readonly (readonly [number, number])[] = [
  [-0.95, 0],
  [-0.95, 0.14],
  [-0.935, 0.185],
  [-0.9, 0.2],
  [-0.7, 0.2],
  [-0.7, 0.13],
  [-0.54, 0.13],
  [-0.54, 0.2],
  [0.54, 0.2],
  [0.54, 0.13],
  [0.7, 0.13],
  [0.7, 0.2],
  [0.9, 0.2],
  [0.935, 0.185],
  [0.95, 0.14],
  [0.95, 0],
];
/** Arêtes du profil qui forment le fond et les flancs des rainures (plus sombres). */
const GROOVE_EDGES = new Set([4, 5, 6, 8, 9, 10]);
/** Voie arc-en-ciel (surprise) : rainures et bords de la planche ; le milieu reste en bois. */
const RAINBOW_EDGES = new Set([2, 3, 4, 5, 6, 8, 9, 10, 11, 12]);
/** Longueur (m) de chaque couleur le long de la voie arc-en-ciel. */
const RAINBOW_BAND = 2.5;

export const TRACK_TOP_Y = 0.2;
export const TRACK_HALF_WIDTH = 0.95;
/** Les roues roulent dans les rainures, centrées à ±0,62 m. */
export const GROOVE_OFFSET = 0.62;
const EDGES = PROFILE.length - 1;
const VERTS_PER_RING = EDGES * 2;
/** Pas d'échantillonnage le long des courbes. */
const ARC_STEP = 1.5;
/** Longueur de bois couverte par une répétition de la texture de grain. */
const GRAIN_REPEAT = 3;

/** Nombre d'anneaux de profil nécessaires pour un lot de segments. */
export function ringCount(segments: readonly Segment[]): number {
  let rings = 1;
  for (const seg of segments) rings += seg.kind === 'line' ? 1 : Math.ceil(seg.length / ARC_STEP);
  return rings;
}

export function trackCapacity(maxRings: number): { vertices: number; indices: number } {
  return { vertices: maxRings * VERTS_PER_RING, indices: (maxRings - 1) * EDGES * 6 };
}

/** Géométrie vide préallouée pour `maxRings` anneaux (réutilisée par le pool de la vue). */
export function createTrackGeometry(maxRings: number): BufferGeometry {
  const cap = trackCapacity(maxRings);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(cap.vertices * 3), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(cap.vertices * 3), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(cap.vertices * 2), 2));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cap.vertices * 3), 3));
  // Lueur de nuit nulle : le matériau partagé (`toyMaterials`) lit cet attribut.
  g.setAttribute('glow', new BufferAttribute(new Float32Array(cap.vertices), 1));
  g.setIndex(new BufferAttribute(new Uint32Array(cap.indices), 1));
  return g;
}

const wood = new Color(PALETTE.woodLight);
const groove = new Color(PALETTE.woodGroove);
const rainbow = BASE_COLORS.map((c) => new Color(PALETTE[c]));
const pose = newPose();

/**
 * Remplit `geometry` avec la voie des `segments`, en coordonnées locales relatives à
 * (anchorX, anchorZ) pour garder de petites valeurs en float32. `startS` = abscisse du
 * premier segment (continuité du grain de bois d'un lot à l'autre). `rainbowGrooves` : voie
 * arc-en-ciel (surprise, GDD §12), rainures et bords changent de couleur le long de la voie.
 */
export function fillTrackGeometry(
  geometry: BufferGeometry,
  segments: readonly Segment[],
  anchorX: number,
  anchorZ: number,
  startS: number,
  rainbowGrooves = false,
): void {
  const position = geometry.getAttribute('position') as BufferAttribute;
  const normal = geometry.getAttribute('normal') as BufferAttribute;
  const uv = geometry.getAttribute('uv') as BufferAttribute;
  const color = geometry.getAttribute('color') as BufferAttribute;
  const index = geometry.getIndex() as BufferAttribute;
  const rings = ringCount(segments);
  const cap = position.count / VERTS_PER_RING;
  if (rings > cap) throw new Error(`fillTrackGeometry : ${rings} anneaux > capacité ${cap}`);

  let ring = 0;
  let s = startS;
  const writeRing = (seg: Segment, local: number): void => {
    seg.sample(local, pose);
    const y = seg.heightAt(local);
    const lx = -Math.sin(pose.heading);
    const lz = -Math.cos(pose.heading);
    const base = ring * VERTS_PER_RING;
    const band = rainbow[Math.floor((s + local) / RAINBOW_BAND) % rainbow.length] as Color;
    let profileV = 0;
    for (let e = 0; e < EDGES; e++) {
      const a = PROFILE[e] as readonly [number, number];
      const b = PROFILE[e + 1] as readonly [number, number];
      const du = b[0] - a[0];
      const dv = b[1] - a[1];
      const len = Math.hypot(du, dv);
      const nu = -dv / len;
      const nv = du / len;
      const c = rainbowGrooves && RAINBOW_EDGES.has(e) ? band : GROOVE_EDGES.has(e) ? groove : wood;
      for (let k = 0; k < 2; k++) {
        const p = k === 0 ? a : b;
        const i = base + e * 2 + k;
        position.setXYZ(i, pose.x - anchorX + p[0] * lx, p[1] + y, pose.z - anchorZ + p[0] * lz);
        normal.setXYZ(i, nu * lx, nv, nu * lz);
        uv.setXY(i, (s + local) / GRAIN_REPEAT, (profileV + (k === 0 ? 0 : len)) * 2);
        color.setXYZ(i, c.r, c.g, c.b);
      }
      profileV += len;
    }
    ring++;
  };

  for (let si = 0; si < segments.length; si++) {
    const seg = segments[si] as Segment;
    const steps = seg.kind === 'line' ? 1 : Math.ceil(seg.length / ARC_STEP);
    for (let k = si === 0 ? 0 : 1; k <= steps; k++) writeRing(seg, (seg.length * k) / steps);
    s += seg.length;
  }

  // Quads entre anneaux successifs, orientés vers l'extérieur du profil.
  let n = 0;
  for (let r = 0; r + 1 < rings; r++) {
    for (let e = 0; e < EDGES; e++) {
      const a0 = r * VERTS_PER_RING + e * 2;
      const b0 = a0 + 1;
      const a1 = a0 + VERTS_PER_RING;
      const b1 = a1 + 1;
      index.setX(n++, a0);
      index.setX(n++, a1);
      index.setX(n++, b0);
      index.setX(n++, b0);
      index.setX(n++, a1);
      index.setX(n++, b1);
    }
  }
  geometry.setDrawRange(0, n);
  for (const attr of [position, normal, uv, color, index]) attr.needsUpdate = true;
  updateBoundingSphere(geometry, position, rings * VERTS_PER_RING);
}

/** Sphère englobante des seuls sommets utilisés (le tampon réutilisé contient des restes). */
function updateBoundingSphere(
  geometry: BufferGeometry,
  position: BufferAttribute,
  used: number,
): void {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < used; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const sphere = geometry.boundingSphere ?? new Sphere();
  sphere.center.set((minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2);
  sphere.radius = Math.hypot(maxX - minX, maxY - minY, maxZ - minZ) / 2;
  geometry.boundingSphere = sphere;
}
