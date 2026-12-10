import type { Rng } from '../core/Rng';

/**
 * Nuages du jour (retour de test, 17 novembre 2026 : en vue cinématique, le ciel bleu était vide).
 * Quelques nuages simples, posés à l'infini comme le Soleil, jamais devant lui. La Lune n'est
 * pas évitée : elle ne se montre que la nuit, quand les nuages sont effacés.
 * Angles en radians ; azimut = `atan2(z, x)`, 0 vers +X (où file le train).
 */
export const CLOUDS = {
  /** Places tout autour du ciel ; celles qui gênent un astre sont montées ou laissées vides. */
  count: 14,
  /** Distance (m) : devant les collines (285 m), derrière le Soleil et la Lune (270 m). */
  distance: 240,
  /**
   * Hauteur de la base (dessous plat) au-dessus de l'horizon (7° à 15°) : au-dessus des collines
   * de la forêt (6°), assez bas pour entrer dans les plans cinématiques, qui voient peu de ciel.
   */
  elevation: [0.12, 0.26],
  /** Hauteur de la base d'un nuage monté au-dessus du Soleil (14° à 17°). */
  highElevation: [0.24, 0.3],
  /** Largeur d'un nuage (m) : 10° à 17° du ciel. */
  width: [44, 70],
  /** Le vent balance tout le ciel de ± `drift` en `driftPeriod` secondes. */
  drift: 0.05,
  driftPeriod: 240,
  /** Rayon apparent du Soleil (19 m à 270 m) plus une marge. */
  bodyRadius: 0.09,
} as const;

/** Une boule du nuage, dans son repère : x le long de l'horizon, y vers le haut, z vers nous. */
export interface CloudPuff {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

export interface CloudSpec {
  readonly azimuth: number;
  readonly elevation: number;
  readonly puffs: readonly CloudPuff[];
}

interface Dir {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** Direction unitaire d'un point du ciel. */
export function skyDirection(azimuth: number, elevation: number): Dir {
  const c = Math.cos(elevation);
  return { x: c * Math.cos(azimuth), y: Math.sin(elevation), z: c * Math.sin(azimuth) };
}

/** Angle entre deux directions (normalisées ou non). */
export function skyAngle(a: Dir, b: Dir): number {
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  const len = Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z);
  return Math.acos(Math.min(1, Math.max(-1, dot / len)));
}

/** Balancement du vent à l'instant `t` (s) : rotation du ciel autour de la verticale. */
export function cloudDrift(t: number): number {
  return CLOUDS.drift * Math.sin((2 * Math.PI * t) / CLOUDS.driftPeriod);
}

/**
 * Un nuage de jouet : une grosse boule au milieu, des plus petites de part et d'autre, chacune
 * mordant sur sa voisine (aucune ne se détache).
 */
function puffsOf(rng: Rng, width: number): CloudPuff[] {
  const n = rng.int(4, 6);
  const big = width * 0.2;
  const puffs: CloudPuff[] = [{ x: 0, y: big * 0.35, z: 0, r: big }];
  const last = [puffs[0] as CloudPuff, puffs[0] as CloudPuff];
  for (let i = 1; i < n; i++) {
    const side = i % 2;
    const prev = last[side] as CloudPuff;
    const r = Math.min(prev.r, big * 0.8) * rng.range(0.75, 0.95);
    const x = prev.x + (side === 1 ? 1 : -1) * prev.r * rng.range(0.6, 0.9);
    const puff = { x, y: r * rng.range(0, 0.25), z: rng.range(-0.3, 0.3) * r, r };
    puffs.push(puff);
    last[side] = puff;
  }
  return puffs;
}

/**
 * Les nuages du ciel, tirés une fois. Un nuage qui toucherait un astre (vent compris) est monté
 * au-dessus ; s'il le touche encore, sa place reste vide. Les tirages ne dépendent pas des astres.
 */
export function cloudLayout(rng: Rng, avoid: readonly Dir[]): CloudSpec[] {
  const clouds: CloudSpec[] = [];
  const step = (2 * Math.PI) / CLOUDS.count;
  for (let i = 0; i < CLOUDS.count; i++) {
    const azimuth = (i + rng.range(-0.3, 0.3)) * step;
    const low = rng.range(CLOUDS.elevation[0], CLOUDS.elevation[1]);
    const high = rng.range(CLOUDS.highElevation[0], CLOUDS.highElevation[1]);
    const puffs = puffsOf(rng, rng.range(CLOUDS.width[0], CLOUDS.width[1]));
    const lowCloud = { azimuth, elevation: low, puffs };
    if (clearOf(lowCloud, avoid)) clouds.push(lowCloud);
    else if (clearOf({ ...lowCloud, elevation: high }, avoid))
      clouds.push({ ...lowCloud, elevation: high });
  }
  return clouds;
}

/** Centre d'une boule (m, autour de la caméra), le ciel tourné de `drift`. */
export function puffCenter(cloud: CloudSpec, puff: CloudPuff, drift: number): Dir {
  const a = cloud.azimuth + drift;
  const base = skyDirection(a, cloud.elevation);
  const d = CLOUDS.distance;
  // x le long de l'horizon (sin, cos), z vers la caméra, y vers le haut.
  return {
    x: base.x * d - Math.sin(a) * puff.x - Math.cos(a) * puff.z,
    y: base.y * d + puff.y,
    z: base.z * d + Math.cos(a) * puff.x - Math.sin(a) * puff.z,
  };
}

/** Aucune boule du nuage ne touche un astre, quel que soit le vent. */
function clearOf(cloud: CloudSpec, avoid: readonly Dir[]): boolean {
  for (const k of [-1, -0.5, 0, 0.5, 1]) {
    const drift = k * CLOUDS.drift;
    for (const puff of cloud.puffs) {
      const c = puffCenter(cloud, puff, drift);
      const room = CLOUDS.bodyRadius + Math.asin(Math.min(1, puff.r / Math.hypot(c.x, c.y, c.z)));
      for (const body of avoid) if (skyAngle(c, body) <= room) return false;
    }
  }
  return true;
}
