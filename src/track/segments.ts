import type { BiomeId } from '../world/biomeIds';
import type { FeatureKind } from '../world/biomes';

/** Pièce spéciale portée par un segment : celles des biomes, et la gare (M5). */
export type TrackFeature = FeatureKind | 'station';

/**
 * Géométrie 2D de la voie, dans le plan horizontal (x, z) du monde.
 *
 * Convention : le cap θ est l'angle `rotation.y` de Three.js. Un objet modélisé face à +X
 * et tourné de θ regarde dans la direction (cos θ, −sin θ). θ croissant = virage à gauche.
 * L'axe global de progression de la voie est +X (θ = 0).
 */
export interface Pose2 {
  x: number;
  z: number;
  heading: number;
}

export const newPose = (): Pose2 => ({ x: 0, z: 0, heading: 0 });

interface SegmentBase {
  readonly length: number;
  readonly start: Readonly<Pose2>;
  readonly end: Readonly<Pose2>;
  /** Pièce du catalogue dont il est issu (ex. `STRAIGHT_16`). */
  readonly piece: string;
  /** Rang de la pièce dans sa lignée depuis le début de la session (clé déterministe). */
  readonly index: number;
  /** Biome traversé par cette pièce (une branche d'aiguillage porte son biome cible). */
  readonly biome: BiomeId;
  /** Abscisse du début de la pièce le long de sa lignée (= abscisse du chemin si suivie). */
  readonly startS: number;
  /** Changement de biome en cours sur cette lignée (mélange après la pointe), sinon `null`. */
  readonly transition: BiomeTransition | null;
  /** Hauteur de la voie au début et à la fin (pente douce, linéaire). */
  readonly y0: number;
  readonly y1: number;
  /** Pièce spéciale (pont, viaduc, tunnel, passage à niveau, gare) : toujours une droite à plat. */
  readonly feature?: TrackFeature;
  /** Écrit dans `out` la pose à l'abscisse locale `s` (bornée à [0, length]). */
  sample(s: number, out: Pose2): Pose2;
  /** Hauteur de la voie à l'abscisse locale `s` (bornée à [0, length]). */
  heightAt(s: number): number;
}

export interface LineSegment extends SegmentBase {
  readonly kind: 'line';
}

export interface ArcSegment extends SegmentBase {
  readonly kind: 'arc';
  readonly radius: number;
  /** Angle balayé, signé : > 0 à gauche, < 0 à droite. */
  readonly angle: number;
}

export type Segment = LineSegment | ArcSegment;

/** La lignée a quitté le biome `from` à l'abscisse `atS` (pointe de l'aiguillage). */
export interface BiomeTransition {
  readonly from: BiomeId;
  readonly atS: number;
}

export interface SegmentMeta {
  readonly piece: string;
  readonly index: number;
  readonly biome?: BiomeId;
  readonly startS?: number;
  readonly transition?: BiomeTransition | null;
  readonly y0?: number;
  readonly y1?: number;
  readonly feature?: TrackFeature;
}

const FREE: SegmentMeta = { piece: 'FREE', index: 0 };

const clampS = (s: number, length: number): number => (s < 0 ? 0 : s > length ? length : s);

function elevation(meta: SegmentMeta, length: number) {
  const y0 = meta.y0 ?? 0;
  const y1 = meta.y1 ?? y0;
  return { y0, y1, heightAt: (s: number): number => y0 + ((y1 - y0) * clampS(s, length)) / length };
}

export function lineSegment(start: Readonly<Pose2>, length: number, meta = FREE): LineSegment {
  const x0 = start.x;
  const z0 = start.z;
  const heading = start.heading;
  const dx = Math.cos(heading);
  const dz = -Math.sin(heading);
  const sample = (s: number, out: Pose2): Pose2 => {
    const t = clampS(s, length);
    out.x = x0 + dx * t;
    out.z = z0 + dz * t;
    out.heading = heading;
    return out;
  };
  return {
    kind: 'line',
    length,
    start: { x: x0, z: z0, heading },
    end: sample(length, newPose()),
    piece: meta.piece,
    index: meta.index,
    biome: meta.biome ?? 'countryside',
    startS: meta.startS ?? 0,
    transition: meta.transition ?? null,
    ...elevation(meta, length),
    ...(meta.feature ? { feature: meta.feature } : {}),
    sample,
  };
}

export function arcSegment(
  start: Readonly<Pose2>,
  radius: number,
  angle: number,
  meta = FREE,
): ArcSegment {
  if (!(radius > 0) || angle === 0) throw new Error('arcSegment : rayon et angle non nuls requis');
  const sign = Math.sign(angle);
  const h0 = start.heading;
  // Centre du cercle, du côté du virage (gauche = (−sin θ, −cos θ)).
  const cx = start.x - sign * radius * Math.sin(h0);
  const cz = start.z - sign * radius * Math.cos(h0);
  const length = radius * Math.abs(angle);
  const sample = (s: number, out: Pose2): Pose2 => {
    const heading = h0 + (sign * clampS(s, length)) / radius;
    out.x = cx + sign * radius * Math.sin(heading);
    out.z = cz + sign * radius * Math.cos(heading);
    out.heading = heading;
    return out;
  };
  const end = sample(length, newPose());
  end.heading = h0 + angle; // valeur exacte, sans erreur d'arrondi
  return {
    kind: 'arc',
    radius,
    angle,
    length,
    start: { x: start.x, z: start.z, heading: h0 },
    end,
    piece: meta.piece,
    index: meta.index,
    biome: meta.biome ?? 'countryside',
    startS: meta.startS ?? 0,
    transition: meta.transition ?? null,
    ...elevation(meta, length),
    sample,
  };
}
