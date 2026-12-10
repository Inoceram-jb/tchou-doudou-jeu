import { newPose, type Segment } from '../track/segments';
import { SEA_Y } from './sea';
import type { TrackHit, TrackIndex } from './TrackIndex';

/**
 * Le port (addendum 0.4, jalon D), logique pure : la première pièce de chaque visite de la mer.
 * D'un côté de la voie, le quai pavé, sur l'île ; de l'autre, une bande de quai puis le mur, au
 * pied duquel l'eau est profonde ; une jetée part du mur vers le large, le phare au bout. Repère
 * de la pièce (`FeatureView`) : x le long de la voie, z vers la mer.
 */

/** Du milieu de la voie à la face du mur, côté mer (m). */
export const HARBOUR_WALL = 4;
/** Quai pavé côté terre, jusqu'à cette distance de la voie (m). */
export const QUAY_WIDTH = 12;
/** Jetée : abscisses le long de la pièce, et son bout (m de la voie, côté mer). */
export const JETTY_X: readonly [number, number] = [30, 34];
export const JETTY_END = 22;
/** Ni décor ni animal à moins de cette distance d'un port (le quai, la jetée, le phare). */
export const HARBOUR_REACH = JETTY_END + 3;
/** Côté mer, le sol plonge dès 1,6 m de la voie : la pente reste cachée sous la bande de quai. */
const DROP_FROM = 1.6;
/** Au pied du mur et sous la jetée, l'eau est profonde : aucun îlot n'y crève la surface. */
const UNDER_WALL = SEA_Y - 2.5;
/** Aux deux bouts du port, le fond remonte vers l'île sur ces quelques mètres. */
const END_RAMP = 6;

const smooth = (t: number): number => {
  const x = t < 0 ? 0 : t > 1 ? 1 : t;
  return x * x * (3 - 2 * x);
};

/** Côté de la mer : +1 à droite de la voie, −1 à gauche ; fixe pour chaque pièce. */
export function harbourWaterSide(seg: Segment): 1 | -1 {
  return seg.index % 2 === 0 ? 1 : -1;
}

const pose = newPose();

/** Écart à la voie de (x, z), compté positivement du côté de la mer. */
function seaward(hit: TrackHit, x: number, z: number): number {
  hit.segment.sample(hit.u, pose);
  const right = (x - pose.x) * Math.sin(pose.heading) + (z - pose.z) * Math.cos(pose.heading);
  return right * harbourWaterSide(hit.segment);
}

/**
 * Sol au point (x, z) dont le point de voie le plus proche est `hit`, partant du sol `h` : sur
 * un port, côté mer, il plonge sous l'eau ; ailleurs, `h` est rendu tel quel.
 */
export function harbourGround(hit: TrackHit, x: number, z: number, h: number): number {
  const seg = hit.segment;
  if (seg.feature !== 'harbour' || seaward(hit, x, z) < DROP_FROM) return h;
  const ends = smooth(Math.min(hit.u, seg.length - hit.u) / END_RAMP);
  return h + (Math.min(h, UNDER_WALL) - h) * ends;
}

/** Mouillages le long du mur, entre le bout du port et la jetée, et à 7,5 m de la voie. */
const MOORING_U = [8, 17, 25] as const;
const MOORING_OFF = 7.5;

export interface Mooring {
  readonly x: number;
  readonly z: number;
  /** Cap de la voie : le bateau amarré lui est parallèle. */
  readonly heading: number;
}

/** Les 2 ou 3 bateaux amarrés d'un port (le nombre suit la pièce, sans tirage). */
export function harbourMoorings(seg: Segment): Mooring[] {
  const off = MOORING_OFF * harbourWaterSide(seg);
  const count = 2 + ((seg.index >> 1) & 1);
  return MOORING_U.slice(0, count).map((u) => {
    seg.sample(u, pose);
    const h = pose.heading;
    return { x: pose.x + Math.sin(h) * off, z: pose.z + Math.cos(h) * off, heading: h };
  });
}

/**
 * Au-dessus de quel point tourne la volée de mouettes du port : côté mer, au-dessus des bateaux
 * amarrés, assez loin du phare pour que le cercle (7 m) ne le touche jamais.
 */
export function harbourGullSpot(seg: Segment): { x: number; z: number } {
  seg.sample(22, pose);
  const off = 10 * harbourWaterSide(seg);
  return {
    x: pose.x + Math.sin(pose.heading) * off,
    z: pose.z + Math.cos(pose.heading) * off,
  };
}

/** Un objet de rayon `radius` posé en (x, z) reste-t-il hors du port (quai, jetée, phare) ? */
export function clearOfHarbour(index: TrackIndex, x: number, z: number, radius: number): boolean {
  return index.nearest(x, z, HARBOUR_REACH + radius)?.segment.feature !== 'harbour';
}
