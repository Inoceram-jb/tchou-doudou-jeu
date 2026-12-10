import type { Segment } from '../track/segments';
import { FRONTIER_MARGIN } from './chunks';
import type { TrackIndex } from './TrackIndex';

/**
 * Tracés qui prolongent les pièces spéciales loin de la voie (retour de recette M2) : la route
 * du passage à niveau, la rivière sous le pont, la vallée (et son filet d'eau) sous le viaduc.
 *
 * Un tracé part du milieu de la pièce, perpendiculaire à la voie, puis s'incurve en douceur
 * vers l'axe latéral du monde (±z) : il ne recule donc presque pas en x, et ne touche jamais
 * les chunks déjà construits derrière la frontière de la voie (voir `FRONTIER_MARGIN`). Il
 * s'arrête avant toute autre portion de voie connue. Logique pure et déterministe.
 */
export type CourseKind = 'road' | 'river' | 'valley';

export interface Course {
  readonly kind: CourseKind;
  readonly segment: Segment;
  /** Polyligne d'un bout à l'autre, en passant par le milieu de la pièce. */
  readonly xs: Float64Array;
  readonly zs: Float64Array;
  /** Distance le long du tracé depuis la voie, pour chaque point ; indice du point sur la voie. */
  readonly along: Float64Array;
  readonly center: number;
  /** Demi-largeur du fond (ou de la chaussée) et largeur des berges (m). */
  readonly halfWidth: number;
  readonly bank: number;
  /** Demi-largeur en chaque point : `halfWidth`, sauf dans les lacs où finit une rivière. */
  readonly widths: Float64Array;
  /**
   * Rayon du lac où finissent le premier et le dernier bout (rivière, ou eau d'une vallée) ;
   * 0 : pas de lac.
   */
  readonly lakes: readonly [number, number];
  /** Profondeur creusée sous la voie (0 : pas de creusement), puis loin de la voie. */
  readonly depth: number;
  readonly farDepth: number;
  /** Hauteur de la voie sur la pièce. */
  readonly y: number;
  /** Boîte englobante, berges comprises. */
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

interface Shape {
  readonly halfWidth: number;
  readonly bank: number;
  readonly depth: number;
  /** Profondeur loin de la voie (au-delà de ≈ 25 m) : une rivière peu profonde reste visible. */
  readonly farDepth: number;
  /** Méandres (rad) : rivières seules. */
  readonly meander: number;
  /** Rayon du lac où finit chaque bout (m) ; 0 : pas de lac (route, vallée sans son eau). */
  readonly lake: number;
}

/** Longueur minimale de chaque tracé de part et d'autre de la voie (m) ; celle des routes. */
export const COURSE_REACH: Readonly<Record<CourseKind, number>> = {
  road: 80,
  river: 90,
  valley: 100,
};
/**
 * Une rivière (ou une vallée et son eau) ne s'arrête pas en vue de la voie (addendum 0.1.1, B3) :
 * elle continue jusqu'à cette distance de toute voie connue (m), `MAX_REACH` m de tracé au plus,
 * et chacun de ses bouts finit dans un lac.
 */
export const RIVER_END_DISTANCE = 160;
const MAX_REACH = 300;
const SHAPES: Readonly<Record<CourseKind, Shape>> = {
  road: { halfWidth: 2.4, bank: 1.5, depth: 0, farDepth: 0, meander: 0, lake: 0 },
  river: { halfWidth: 2.2, bank: 4, depth: 2.4, farDepth: 0.8, meander: 0.32, lake: 7.5 },
  valley: { halfWidth: 5, bank: 14, depth: 10, farDepth: 10, meander: 0, lake: 0 },
};
/** Profondeur maximale creusée sous la voie (le sol de repli doit rester plus bas). */
export const MAX_CARVE_DEPTH = Math.max(...Object.values(SHAPES).map((sh) => sh.depth));
/** Filet d'eau au fond de la vallée : suit la vallée, sans creuser davantage. */
const VALLEY_STREAM: Shape = {
  halfWidth: 1.8,
  bank: 1,
  depth: 0,
  farDepth: 0,
  meander: 0,
  lake: 4.5,
};
/**
 * Profil d'un lac, point par point jusqu'au bout du tracé : part du rayon du lac ajoutée à la
 * demi-largeur de la rivière ; le dernier point ferme le lac en pointe.
 */
const LAKE_PROFILE = [0.35, 0.75, 1, 1, 0.85, 0.55, 0] as const;
const LAKE_TIP = 0.3;
/** Points de rivière au moins entre la voie et le lac, et marge entre le lac et des rails (m). */
const MIN_BEFORE_LAKE = 2;
/** Étang de repli, quand le lac n'a pas sa place (part de son rayon). */
const SMALL_LAKE = 0.6;
const LAKE_CLEARANCE = 4;

/** Demi-largeur au `k`-ième point d'un lac de rayon `lake` (rivière de demi-largeur `half`). */
const lakeWidth = (half: number, lake: number, k: number): number =>
  k === LAKE_PROFILE.length - 1 ? LAKE_TIP : half + (lake - half) * (LAKE_PROFILE[k] as number);
const STEP = 3;
/** Distance sur laquelle le tracé passe de « perpendiculaire à la voie » à « latéral (±z) ». */
const BEND = 12;
/** Une autre voie à moins de (largeur + berges + cette marge) repousse le tracé. */
const REPEL_MARGIN = 8;
const REPEL = 2.5;
/** Le tracé revient doucement vers sa direction prévue (fraction par pas). */
const RELAX = 0.2;
/** Le tracé s'arrête s'il passerait à moins de (demi-largeur + cette marge) des rails. */
const HARD_CLEARANCE = 2;
const MEANDER_WAVELENGTH = 14;
/** La rivière est profonde sous le pont, puis devient peu profonde entre 8 et 28 m. */
const DEEP_NEAR = 8;
const DEEP_FADE = 20;

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

export function coursesFor(seg: Segment, index: TrackIndex): Course[] {
  switch (seg.feature) {
    case 'bridge':
      return [course('river', SHAPES.river, seg, index, SHAPES.river.lake)];
    case 'crossing':
      return [course('road', SHAPES.road, seg, index, 0)];
    case 'viaduct': {
      // La vallée s'arrête là où le lac de son filet d'eau trouve sa place.
      const valley = course('valley', SHAPES.valley, seg, index, VALLEY_STREAM.lake);
      return [valley, withShape(valley, 'river', VALLEY_STREAM)];
    }
    default:
      return [];
  }
}

/** Profondeur creusée à `along` mètres de la voie le long du tracé. */
export function courseDepth(c: Course, along: number): number {
  return c.farDepth + (c.depth - c.farDepth) * (1 - smooth((along - DEEP_NEAR) / DEEP_FADE));
}

/**
 * Après `courseDistance` : distance le long du tracé (depuis la voie) du point projeté, et
 * demi-largeur du tracé à cet endroit (plus large dans un lac).
 */
export let lastAlong = 0;
export let lastWidth = 0;

/** Distance horizontale de (x, z) à l'axe du tracé (et `lastAlong`). */
export function courseDistance(c: Course, x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i + 1 < c.xs.length; i++) {
    const ax = c.xs[i] as number;
    const az = c.zs[i] as number;
    const dx = (c.xs[i + 1] as number) - ax;
    const dz = (c.zs[i + 1] as number) - az;
    const len2 = dx * dx + dz * dz;
    let t = len2 > 0 ? ((x - ax) * dx + (z - az) * dz) / len2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
    if (d < best) {
      best = d;
      const a0 = c.along[i] as number;
      lastAlong = a0 + ((c.along[i + 1] as number) - a0) * t;
      const w0 = c.widths[i] as number;
      lastWidth = w0 + ((c.widths[i + 1] as number) - w0) * t;
    }
  }
  return best;
}

/** Point du tracé à `along` m du milieu de la pièce (positif d'un côté, négatif de l'autre). */
export function pointOnCourse(c: Course, along: number): { x: number; z: number } {
  const step = along >= 0 ? 1 : -1;
  const target = Math.abs(along);
  let i = c.center;
  while (i + step >= 0 && i + step < c.xs.length && (c.along[i + step] as number) < target) {
    i += step;
  }
  const j = i + step;
  if (j < 0 || j >= c.xs.length) return { x: c.xs[i] as number, z: c.zs[i] as number };
  const a0 = c.along[i] as number;
  const a1 = c.along[j] as number;
  const t = a1 > a0 ? (target - a0) / (a1 - a0) : 0;
  return {
    x: (c.xs[i] as number) + ((c.xs[j] as number) - (c.xs[i] as number)) * t,
    z: (c.zs[i] as number) + ((c.zs[j] as number) - (c.zs[i] as number)) * t,
  };
}

/** (x, z) est-il dans la boîte englobante du tracé, élargie de `margin` ? */
export function nearCourse(c: Course, x: number, z: number, margin = 0): boolean {
  return (
    x >= c.minX - margin && x <= c.maxX + margin && z >= c.minZ - margin && z <= c.maxZ + margin
  );
}

/** `lake` : rayon du lac à loger à chaque bout (celui de l'eau du tracé), 0 s'il n'y en a pas. */
function course(
  kind: CourseKind,
  shape: Shape,
  seg: Segment,
  index: TrackIndex,
  lake: number,
): Course {
  const mid = seg.sample(seg.length / 2, { x: 0, z: 0, heading: 0 });
  const theta = mid.heading;
  const reach = COURSE_REACH[kind];
  // Une rivière continue tant qu'une voie connue est en vue ; une route garde sa longueur.
  const maxReach = lake > 0 ? MAX_REACH : reach;
  // Le sens des méandres dépend de la pièce (déterministe).
  const phase = (seg.index * 2.399) % (2 * Math.PI);
  const repelRadius = shape.halfWidth + shape.bank + REPEL_MARGIN;
  const hardClearance = shape.halfWidth + HARD_CLEARANCE;
  const minX = seg.start.x - FRONTIER_MARGIN + 2 + shape.halfWidth + shape.bank;
  const near = { x: 0, z: 0, heading: 0 };
  const sides: { x: number; z: number }[][] = [];
  const lakes: number[] = [];
  for (const side of [1, -1]) {
    // Gauche : φ = θ + π/2 ; droite : φ = θ − π/2. Les deux tournent de −θ pour finir en ±z.
    const phi0 = theta + (side * Math.PI) / 2;
    let phi = phi0;
    const pts: { x: number; z: number }[] = [];
    let x = mid.x;
    let z = mid.z;
    for (let t = STEP; t <= maxReach; t += STEP) {
      const wiggle =
        shape.meander * smooth((t - BEND) / 10) * Math.sin(t / MEANDER_WAVELENGTH + phase);
      const nominal = phi0 - theta * smooth(t / BEND) + side * wiggle;
      phi += wrap(nominal - phi) * RELAX;
      // Une autre portion de voie approche (virage voisin) : le tracé s'en écarte.
      const hit = index.nearest(x, z, repelRadius, seg);
      if (hit) {
        hit.segment.sample(hit.u, near);
        const ax = x - near.x;
        const az = z - near.z;
        const len = Math.hypot(ax, az) || 1;
        const w = REPEL * (1 - hit.distance / repelRadius) * smooth((t - 6) / 10);
        phi = Math.atan2(-(-Math.sin(phi) + (w * az) / len), Math.cos(phi) + (w * ax) / len);
      }
      x += Math.cos(phi) * STEP;
      z -= Math.sin(phi) * STEP;
      // Arrêt seulement s'il allait toucher les rails, ou revenir sur des chunks déjà construits.
      if (t > 6 && index.nearest(x, z, hardClearance, seg)) break;
      if (x < minX) break;
      pts.push({ x, z });
      // Assez long, et plus aucune voie connue en vue : la rivière peut finir ici.
      if (t >= reach && !index.nearest(x, z, RIVER_END_DISTANCE)) break;
    }
    lakes.push(fitLake(pts, lake, shape, seg, index));
    sides.push(pts);
  }
  const ordered = [...(sides[0] as { x: number; z: number }[]).reverse(), mid, ...(sides[1] ?? [])];
  const xs = Float64Array.from(ordered, (p) => p.x);
  const zs = Float64Array.from(ordered, (p) => p.z);
  const ends: [number, number] = [lakes[0] ?? 0, lakes[1] ?? 0];
  return build(kind, shape, seg, xs, zs, (sides[0] as unknown[]).length, ends);
}

/**
 * Loge un lac au bout de `pts` (de la voie vers le large) et renvoie son rayon : celui demandé
 * (`lake`), sinon un étang plus petit quand la place manque. Le tracé est raccourci tant que le
 * lac toucherait des rails ou des chunks déjà construits. 0 s'il n'y a pas de lac à poser, ou
 * plus assez de tracé pour lui.
 */
function fitLake(
  pts: { x: number; z: number }[],
  lake: number,
  shape: Shape,
  seg: Segment,
  index: TrackIndex,
): number {
  if (lake <= 0) return 0;
  const count = LAKE_PROFILE.length;
  const limitX = seg.start.x - FRONTIER_MARGIN + 2 + shape.bank;
  for (const radius of [lake, lake * SMALL_LAKE]) {
    for (let n = pts.length; n >= count + MIN_BEFORE_LAKE; n--) {
      let fits = true;
      for (let k = 0; k < count && fits; k++) {
        const p = pts[n - count + k] as { x: number; z: number };
        const w = Math.max(shape.halfWidth, lakeWidth(shape.halfWidth, radius, k));
        // Toute voie compte, celle du pont comprise : le lac ne ronge pas son remblai.
        fits = p.x - w >= limitX && !index.nearest(p.x, p.z, w + LAKE_CLEARANCE);
      }
      if (fits) {
        pts.length = n;
        return radius;
      }
    }
  }
  return 0;
}

/** Écart d'angle ramené dans ]−π, π]. */
function wrap(a: number): number {
  return a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
}

function withShape(c: Course, kind: CourseKind, shape: Shape): Course {
  return build(kind, shape, c.segment, c.xs, c.zs, c.center, c.lakes);
}

/** `ends` : rayon du lac qui a sa place à chaque bout ; posé si la forme a de l'eau (`lake`). */
function build(
  kind: CourseKind,
  shape: Shape,
  seg: Segment,
  xs: Float64Array,
  zs: Float64Array,
  center: number,
  ends: readonly [number, number],
): Course {
  const n = xs.length;
  const widths = new Float64Array(n).fill(shape.halfWidth);
  if (shape.lake > 0) {
    const count = LAKE_PROFILE.length;
    for (let k = 0; k < count; k++) {
      if (ends[0] > 0) widths[count - 1 - k] = lakeWidth(shape.halfWidth, ends[0], k);
      if (ends[1] > 0) widths[n - count + k] = lakeWidth(shape.halfWidth, ends[1], k);
    }
  }
  // Distance le long du tracé depuis la voie (milieu de la pièce), pour chaque point.
  const along = new Float64Array(xs.length);
  for (let i = center + 1; i < xs.length; i++) {
    along[i] =
      (along[i - 1] as number) +
      Math.hypot(
        (xs[i] as number) - (xs[i - 1] as number),
        (zs[i] as number) - (zs[i - 1] as number),
      );
  }
  for (let i = center - 1; i >= 0; i--) {
    along[i] =
      (along[i + 1] as number) +
      Math.hypot(
        (xs[i] as number) - (xs[i + 1] as number),
        (zs[i] as number) - (zs[i + 1] as number),
      );
  }
  const w = Math.max(shape.halfWidth, shape.lake) + shape.bank;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < xs.length; i++) {
    minX = Math.min(minX, (xs[i] as number) - w);
    maxX = Math.max(maxX, (xs[i] as number) + w);
    minZ = Math.min(minZ, (zs[i] as number) - w);
    maxZ = Math.max(maxZ, (zs[i] as number) + w);
  }
  return {
    kind,
    segment: seg,
    xs,
    zs,
    along,
    center,
    halfWidth: shape.halfWidth,
    bank: shape.bank,
    widths,
    lakes: ends,
    depth: shape.depth,
    farDepth: shape.farDepth,
    y: seg.y0,
    minX,
    maxX,
    minZ,
    maxZ,
  };
}
