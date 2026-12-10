import type { Rng } from '../core/Rng';
import { DECOR_INFO, type DecorKind } from '../models/decor';
import { BASE_COLORS, type BaseColor } from '../models/palette';
import { newPose } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import { houseColor, vocalName } from '../world/houseColors';

/** La maison du défi : celle de la campagne (« la maison »), repeinte de la couleur cherchée. */
export const HOUSE_KIND: DecorKind = 'farmhouse';
export const HOUSE_RADIUS = DECOR_INFO[HOUSE_KIND].radius;
/** Elle se pose de … à … m devant la loco (le long de la voie). */
export const HOUSE_AHEAD: readonly [number, number] = [120, 260];
/** À … m de l'axe de la voie : tout près, immanquable, sans toucher le train. */
export const HOUSE_SIDE = 10;
/** Tant qu'elle est là, le décor à moins de … m de son emprise s'efface (`DecorView`). */
export const HOUSE_CLEARING = 2.5;
/** Voie sans pièce spéciale avant et après la maison (là où l'enfant siffle). */
const CLEAR_BEFORE = 60;
const CLEAR_AFTER = 12;
/** D'où l'on regarde : par le travers, et de plus loin à l'approche (m avant le travers). */
const APPROACH_VIEW = 35;
/** Hauteur de l'œil au-dessus de la voie, et du point visé au-dessus du pied de la maison (m). */
const EYE_HEIGHT = 3;
const AIM_HEIGHT = 2.5;
const PATH_STEP = 4;
const SIGHT_STEP = 1;
/** Demi-emprise du socle (4,6 × 3,6 m, débord compris), dans le repère du modèle. */
const HALF_WIDTH = 2.44;
const HALF_DEPTH = 1.94;
/**
 * Le pied de la maison suit le sol en son centre ; il monte si le sol de son emprise le dépasse
 * de plus de … m (le socle dépasse du pied de 0,35 m). Plus bas que … m sous lui, le terrain
 * est trop en pente (le socle descend de 4 m).
 */
const BURY = 0.3;
const MAX_DROP = 2;
/** Un animal (il se promène) à moins de … m de ses murs : la maison se pose ailleurs. */
const AGENT_MARGIN = 4;

/** Un objet du décor, tel que le monde l'a posé. */
export interface DecorSpot {
  readonly id: number;
  readonly kind: DecorKind;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Variation de teinte dans [0, 1) (façade pastel d'un immeuble). */
  readonly tint: number;
}

/** Les bâtiments à moins de … m de la maison ne doivent pas avoir la couleur demandée. */
const UNIQUE_COLOR_RADIUS = 100;

/**
 * Couleur à faire chercher : celle d'aucun bâtiment voisin, pour qu'il n'y ait qu'une bonne
 * réponse (si toutes sont prises autour, n'importe laquelle).
 */
export function challengeColor(
  house: { readonly id: number; readonly x: number; readonly z: number },
  decor: Iterable<DecorSpot>,
  rng: Rng,
): BaseColor {
  const taken = new Set<BaseColor>();
  for (const d of decor) {
    if (d.id === house.id || !vocalName(d.kind)) continue;
    if (Math.hypot(d.x - house.x, d.z - house.z) > UNIQUE_COLOR_RADIUS) continue;
    const color = houseColor(d.kind, d.tint);
    if (color) taken.add(color);
  }
  const free = BASE_COLORS.filter((c) => !taken.has(c));
  return rng.pick(free.length > 0 ? free : BASE_COLORS);
}

/** Où poser la maison du défi « Où est… ? ». */
export interface HouseSpot {
  /** Abscisse du chemin par le travers de la maison. */
  readonly s: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** `rotation.y` : la porte (+X du modèle) regarde la voie. */
  readonly rotation: number;
}

export interface HouseQuery {
  readonly path: TrackPath;
  /** Abscisse de l'avant de la loco. */
  readonly front: number;
  /** Tire le côté de la voie essayé d'abord. */
  readonly rng: Rng;
  ground(x: number, z: number): number;
  /** Le monde : loin de toute autre voie, route, rivière, lac ou gare (`decorAllowed`). */
  buildable(x: number, z: number, radius: number): boolean;
  /** Les animaux, là où ils sont : on ne pose pas une maison sur eux. */
  readonly agents: Iterable<{ readonly x: number; readonly z: number }>;
}

/**
 * Place de la maison du défi « Où est… ? » (retour de test sur B1 : un bâtiment existant était
 * parfois trop loin pour être vu) : à 10 m de la voie, de 120 à 260 m devant ; sur un sol
 * libre, que rien ne cache depuis la voie ; la plus plate (son socle dépasse le moins), puis la
 * plus proche. Le décor qui la serre de trop près s'efface (`HOUSE_CLEARING`). Logique pure ;
 * `null` s'il n'y a pas de place.
 */
export function challengeHouseSpot(q: HouseQuery): HouseSpot | null {
  const ranked = [...freeSpots(q)].sort(
    (a, b) => Math.round(a.drop / DROP_STEP) - Math.round(b.drop / DROP_STEP) || a.s - b.s,
  );
  const seen = (h: HouseSpot) =>
    visible(q.path, h.s, h, q) && visible(q.path, h.s - APPROACH_VIEW, h, q);
  const best = ranked.find(seen);
  return best ? { s: best.s, x: best.x, y: best.y, z: best.z, rotation: best.rotation } : null;
}

/** Les pentes se comparent à … m près : sur un sol presque plat, la plus proche gagne. */
const DROP_STEP = 0.25;

/** Places libres le long de la fenêtre, des deux côtés de la voie (`drop` : socle visible). */
function* freeSpots(q: HouseQuery): Generator<HouseSpot & { readonly drop: number }> {
  const { path, front } = q;
  const to = Math.min(front + HOUSE_AHEAD[1], path.endS - CLEAR_AFTER);
  const first = q.rng.chance(0.5) ? 1 : -1;
  const agents = [...q.agents];
  const near = HOUSE_RADIUS + AGENT_MARGIN;
  const pose = newPose();
  for (let s = front + HOUSE_AHEAD[0]; s <= to; s += PATH_STEP) {
    if (hasFeature(path, s - CLEAR_BEFORE, s + CLEAR_AFTER)) continue;
    path.sample(s, pose);
    const h = pose.heading;
    for (const side of [first, -first]) {
      // Côté gauche : (−sin θ, −cos θ) ; la porte regarde la voie.
      const x = pose.x - Math.sin(h) * side * HOUSE_SIDE;
      const z = pose.z - Math.cos(h) * side * HOUSE_SIDE;
      if (!q.buildable(x, z, HOUSE_RADIUS)) continue;
      if (agents.some((a) => Math.hypot(a.x - x, a.z - z) < near)) continue;
      const rotation = h - (side * Math.PI) / 2;
      const foot = footing(x, z, rotation, q);
      if (foot) yield { s, x, z, rotation, ...foot };
    }
  }
}

/** Pied de la maison sur son emprise, et socle visible côté aval ; `null` : trop en pente. */
function footing(
  x: number,
  z: number,
  rotation: number,
  q: HouseQuery,
): { y: number; drop: number } | null {
  const c = Math.cos(rotation);
  const s = Math.sin(rotation);
  let low = Infinity;
  let high = -Infinity;
  for (const lx of [-HALF_WIDTH, 0, HALF_WIDTH]) {
    for (const lz of [-HALF_DEPTH, 0, HALF_DEPTH]) {
      const h = q.ground(x + lx * c + lz * s, z - lx * s + lz * c);
      low = Math.min(low, h);
      high = Math.max(high, h);
    }
  }
  const y = Math.max(q.ground(x, z), high - BURY);
  return y - low > MAX_DROP ? null : { y, drop: y - low };
}

/**
 * Une pièce spéciale (tunnel, pont, gare…) chevauche-t-elle [a, b] sur le chemin ? Le pont de
 * mer ne compte pas (addendum 0.4, jalon C) : il ne cache rien, et la maison, elle, reste sur
 * l'île (`buildable` refuse l'eau).
 */
function hasFeature(path: TrackPath, a: number, b: number): boolean {
  for (let i = path.indexAt(a); i < path.segmentCount; i++) {
    if (path.startOf(i) > b) break;
    const feature = path.segments[i]?.feature;
    if (feature && feature !== 'seaBridge') return true;
  }
  return false;
}

const eyePose = newPose();

/** Depuis la voie en `at`, aucun relief ne cache la maison (le décor proche, lui, s'efface). */
function visible(path: TrackPath, at: number, house: HouseSpot, q: HouseQuery): boolean {
  path.sample(at, eyePose);
  const eyeY = path.heightAt(at) + EYE_HEIGHT;
  const dx = house.x - eyePose.x;
  const dz = house.z - eyePose.z;
  const length = Math.hypot(dx, dz);
  const aimY = house.y + AIM_HEIGHT;
  const reach = length - HOUSE_RADIUS;
  for (let d = SIGHT_STEP; d < reach; d += SIGHT_STEP) {
    const t = d / length;
    if (q.ground(eyePose.x + dx * t, eyePose.z + dz * t) > eyeY + (aimY - eyeY) * t) return false;
  }
  return true;
}
