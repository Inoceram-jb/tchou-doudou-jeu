import { BOING, boingScale } from '../copilot/touchFx';
import type { Rng } from '../core/Rng';
import type { PALETTE } from '../models/palette';
import type { Pose2 } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS } from '../world/biomes';

/** La citerne arrose en roulant (m/s) : à l'arrêt, elle attend. */
export const WATER_MIN_SPEED = 1;

/** Ce que la citerne regarde avant d'arroser, puis à chaque pas du jet. */
export interface WaterContext {
  /** Une pièce spéciale (pont, viaduc, tunnel, passage à niveau, gare) sous elle ou devant. */
  readonly feature: boolean;
  readonly biome: BiomeId;
  /** Il pleut ou il neige. */
  readonly pouring: boolean;
  /** Plein jour : ni crépuscule, ni nuit, ni aube (18 novembre 2026). */
  readonly day: boolean;
  /** Vitesse du train (m/s, négative en marche arrière). */
  readonly speed: number;
}

/**
 * La citerne peut-elle arroser (addendum 0.3 §9) : là où son biome le permet (pas en ville),
 * hors pièce spéciale, le jour, jamais sous la pluie ni la neige, en roulant.
 */
export function canWater(ctx: WaterContext): boolean {
  return (
    !ctx.feature &&
    BIOME_DEFS[ctx.biome].canWater &&
    !ctx.pouring &&
    ctx.day &&
    Math.abs(ctx.speed) >= WATER_MIN_SPEED
  );
}

/** Une pièce spéciale entre les abscisses `a` et `b` (dans n'importe quel ordre) ? */
export function featureBetween(path: TrackPath, a: number, b: number): boolean {
  const from = path.indexAt(Math.min(a, b));
  const to = path.indexAt(Math.max(a, b));
  for (let i = from; i <= to; i++) if (path.segments[i]?.feature !== undefined) return true;
  return false;
}

/** Fleurs gardées en terre : un maillage instancié à nombre fixe. */
export const FLOWER_CAPACITY = 120;

/** Les cases des fleurs : la plus ancienne est reprise quand tout est pris. */
export class FlowerRing {
  private planted = 0;

  constructor(readonly capacity = FLOWER_CAPACITY) {}

  /** La case de la prochaine fleur. */
  next(): number {
    return this.planted++ % this.capacity;
  }

  /** Fleurs en terre. */
  get count(): number {
    return Math.min(this.planted, this.capacity);
  }

  /** Fleurs plantées depuis le début (e2e). */
  get total(): number {
    return this.planted;
  }
}

/** Une fleur sort de terre en… (s), puis fait boing ; ensuite elle ne bouge plus. */
export const FLOWER_GROW = 0.18;
export const FLOWER_SETTLED = FLOWER_GROW + BOING.seconds;

/**
 * Échelle d'une fleur d'âge `age` (s ; négatif : pas encore éclose) : elle pousse, puis le
 * rebond de `boingScale` (l'horizontale compense à moitié). Écrit dans `out`.
 */
export function flowerScale(
  age: number,
  out: { xz: number; y: number },
): { xz: number; y: number } {
  if (age <= 0) {
    out.xz = 0;
    out.y = 0;
  } else if (age < FLOWER_GROW) {
    out.xz = age / FLOWER_GROW;
    out.y = out.xz;
  } else {
    out.y = boingScale(age - FLOWER_GROW);
    out.xz = 1 - (out.y - 1) / 2;
  }
  return out;
}

/** Une rangée de fleurs (une de chaque côté) tous les… (m parcourus en arrosant). */
export const FLOWER_STEP = 2.2;
/** Distance des fleurs à l'axe de la voie (m) : entre le ballast et les clôtures (4,5 m). */
export const FLOWER_OFFSET: readonly [number, number] = [2.6, 3.4];
/** Jeu le long de la voie (m), pour que les rangées ne soient pas alignées au cordeau. */
const FLOWER_JITTER = 0.6;
/** Les gouttes volent ce temps avant de toucher le sol : la fleur pousse alors (s). */
export const SPRAY_FLIGHT = 0.7;

/** Couleurs des pétales (le cœur est jaune) : la palette, et des marguerites blanches. */
export const FLOWER_COLORS: readonly (keyof typeof PALETTE)[] = [
  'tomato',
  'violet',
  'sky',
  'orange',
  'white',
];

/** Un jet de citerne : il dure `seconds`, et compte les mètres parcourus pour planter. */
export class SprayRun {
  private left: number;
  /** La première rangée vient vite : à mi-pas. */
  private travelled = FLOWER_STEP / 2;

  constructor(seconds: number) {
    this.left = seconds;
  }

  get done(): boolean {
    return this.left <= 0;
  }

  /** Un pas logique (`ds` : déplacement du wagon, m) : rangées de fleurs à planter. */
  step(dt: number, ds: number): number {
    this.left -= dt;
    this.travelled += Math.abs(ds);
    const rows = Math.floor(this.travelled / FLOWER_STEP);
    this.travelled -= rows * FLOWER_STEP;
    return rows;
  }
}

export interface FlowerSpot {
  x: number;
  z: number;
  color: keyof typeof PALETTE;
  /** Rotation autour de la verticale (rad). */
  turn: number;
}

export const newFlowerSpot = (): FlowerSpot => ({ x: 0, z: 0, color: 'white', turn: 0 });

/**
 * Où pousse une fleur : à côté du point `at` de la voie, du côté `side` (+1 : à gauche). Écrit
 * dans `out` (pas d'allocation pendant le jet).
 */
export function flowerSpot(at: Pose2, side: 1 | -1, rng: Rng, out = newFlowerSpot()): FlowerSpot {
  const off = rng.range(FLOWER_OFFSET[0], FLOWER_OFFSET[1]) * side;
  const along = rng.range(-FLOWER_JITTER, FLOWER_JITTER);
  const c = Math.cos(at.heading);
  const s = Math.sin(at.heading);
  // Avant (cos θ, −sin θ), gauche (−sin θ, −cos θ).
  out.x = at.x + c * along - s * off;
  out.z = at.z - s * along - c * off;
  out.color = rng.pick(FLOWER_COLORS);
  out.turn = rng.range(0, Math.PI * 2);
  return out;
}
