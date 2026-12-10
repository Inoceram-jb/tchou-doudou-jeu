import type { Rng, WeightedEntry } from '../core/Rng';
import type { BiomeId } from '../world/biomeIds';
import { BIOME_DEFS } from '../world/biomes';
import type { FeatureKind } from '../world/biomes';
import {
  CURVE_RADII,
  FEATURE_CHAIN,
  FEATURE_LENGTH,
  FEATURE_SPACING,
  PIECES,
  STATION_LENGTH,
} from './PieceCatalog';
import {
  arcSegment,
  lineSegment,
  type BiomeTransition,
  type Pose2,
  type Segment,
  type TrackFeature,
} from './segments';

const deg = (d: number): number => (d * Math.PI) / 180;

/** La direction de dérive oscille lentement dans ±15° autour de l'axe global +X. */
export const MAX_DRIFT = deg(15);
/** Le cap de la voie reste dans un cône de ±70° autour de la dérive (GDD §5.2). */
export const MAX_OFFSET_FROM_DRIFT = deg(70);
const DRIFT_STEP = deg(3);
/** Au-delà de cet écart à la dérive, les virages qui ramènent vers elle sont favorisés. */
const STEER_BACK_FROM = deg(35);
const EPS = 1e-12;
/** GDD §5.2 : PENTE_DOUCE, pente d'au plus 4 %. */
export const MAX_GRADE = 0.04;
/** Probabilité, à chaque pièce, de choisir une nouvelle hauteur cible. */
const RETARGET_CHANCE = 0.12;

interface Candidate {
  readonly pieceId: string;
  readonly kind: 'line' | 'arc';
  readonly length: number;
  readonly turn: number;
  readonly weight: number;
}

/** Pièce imposée (ex. courbe d'aiguillage). `angle` signé : > 0 à gauche. */
export type ForcedPiece =
  | { readonly piece: string; readonly kind: 'line'; readonly length: number }
  | {
      readonly piece: string;
      readonly kind: 'arc';
      readonly angle: number;
      readonly radius: number;
    };

/** Contraintes ponctuelles sur la prochaine pièce (préparation et branches d'aiguillage). */
export interface StepConstraint {
  readonly force?: ForcedPiece;
  /** Bornes absolues du cap en fin de pièce (une branche ne revient pas vers l'autre). */
  readonly minHeading?: number;
  readonly maxHeading?: number;
  /** Ramener le cap à moins de cet écart de la dérive (avant un aiguillage). */
  readonly steerWithin?: number;
  /** Pièce à plat (pont, tunnel, passage à niveau…). */
  readonly level?: boolean;
  /** Une pièce spéciale du biome peut être placée ici (voie ordinaire, loin d'un aiguillage). */
  readonly feature?: boolean;
  /** Placer une gare ici (décidé par le `TrackStreamer`). */
  readonly station?: boolean;
}

export interface GeneratorState {
  readonly pose: Readonly<Pose2>;
  readonly drift: number;
  readonly index: number;
  readonly biome: BiomeId;
  /** Abscisse de lignée courante (fin de la dernière pièce). */
  readonly s: number;
  readonly transition: BiomeTransition | null;
  /** Hauteur de la voie en fin de dernière pièce, et hauteur visée. */
  readonly elevation: number;
  readonly targetElevation: number;
  /**
   * La pièce d'ouverture du biome (`FeatureRules.opening`) reste à poser : vrai à l'entrée dans
   * le biome (défaut), reporté d'une branche à l'autre tant qu'il ne change pas.
   */
  readonly openingDue: boolean;
}

/**
 * Générateur de voie infinie, pièce par pièce, entièrement déterminé par son `Rng`.
 *
 * Non-recroisement garanti par construction : |cap| ≤ 15° + 70° = 85° < 90°, donc la voie
 * progresse strictement vers +X et ne peut jamais revenir sur elle-même.
 */
export class TrackGenerator {
  private readonly current: Pose2;
  private index: number;
  private driftAngle: number;
  private readonly biomeId: BiomeId;
  private lineS: number;
  private readonly transition: BiomeTransition | null;
  private y: number;
  private targetY: number;
  /** Sous-flux à part : les pièces spéciales ne changent pas le tirage de la voie ordinaire. */
  private readonly featureRng: Rng;
  private nextFeatureS: number;
  /** Pièces raboutables encore à poser à la suite (pont de mer), et l'espacement qui suivra. */
  private chainKind: FeatureKind = 'seaBridge';
  private chainLeft = 0;
  private chainGap = 0;
  private openingDue: boolean;
  private readonly candidates: Candidate[] = [];
  private readonly table: WeightedEntry<Candidate>[] = [];

  constructor(
    private readonly rng: Rng,
    state: Partial<GeneratorState> = {},
  ) {
    this.current = { ...(state.pose ?? { x: 0, z: 0, heading: 0 }) };
    this.driftAngle = state.drift ?? 0;
    this.index = state.index ?? 0;
    this.biomeId = state.biome ?? 'countryside';
    this.lineS = state.s ?? 0;
    this.transition = state.transition ?? null;
    this.y = state.elevation ?? 0;
    this.targetY = state.targetElevation ?? this.y;
    this.openingDue = state.openingDue ?? true;
    this.featureRng = rng.fork('features');
    this.nextFeatureS = this.lineS + this.featureRng.range(...this.featureSpacing());
    for (const p of PIECES) {
      if (p.kind === 'line') {
        this.candidates.push({
          pieceId: p.id,
          kind: 'line',
          length: p.length,
          turn: 0,
          weight: p.weight,
        });
      } else {
        for (const sign of [1, -1]) {
          this.candidates.push({
            pieceId: p.id,
            kind: 'arc',
            length: 0,
            turn: sign * p.angle,
            weight: p.weight,
          });
        }
      }
    }
  }

  get drift(): number {
    return this.driftAngle;
  }

  get pose(): Readonly<Pose2> {
    return this.current;
  }

  get biome(): BiomeId {
    return this.biomeId;
  }

  /** Hauteur de la voie à la fin de la dernière pièce générée. */
  get elevation(): number {
    return this.y;
  }

  /** Abscisse de lignée de la fin de la dernière pièce générée. */
  get s(): number {
    return this.lineS;
  }

  /** Nouveau générateur qui repart d'ici (même pose, dérive et rang), avec son propre `Rng`. */
  fork(rng: Rng, overrides: Partial<GeneratorState> = {}): TrackGenerator {
    const biome = overrides.biome ?? this.biomeId;
    // Changer de biome à une pointe démarre une transition (mélange après la pointe).
    const entering = biome !== this.biomeId;
    const transition = entering ? { from: this.biomeId, atS: this.lineS } : this.transition;
    return new TrackGenerator(rng, {
      openingDue: entering || this.openingDue,
      pose: this.current,
      drift: this.driftAngle,
      index: this.index,
      s: this.lineS,
      transition,
      elevation: this.y,
      targetElevation: this.targetY,
      ...overrides,
      biome,
    });
  }

  next(constraint: StepConstraint = {}): Segment {
    this.driftAngle = clamp(
      this.driftAngle + this.rng.range(-DRIFT_STEP, DRIFT_STEP),
      -MAX_DRIFT,
      MAX_DRIFT,
    );
    // 1. La pièce (imposée ou tirée au sort) et sa longueur.
    const f = constraint.force;
    const feature: TrackFeature | null = f
      ? null
      : constraint.station
        ? 'station'
        : this.featureHere(constraint);
    let piece: string;
    let kind: 'line' | 'arc';
    let length: number;
    let radius = 0;
    let turn = 0;
    if (feature) {
      piece = feature.toUpperCase();
      kind = 'line';
      length = feature === 'station' ? STATION_LENGTH : FEATURE_LENGTH[feature];
    } else if (f) {
      piece = f.piece;
      kind = f.kind;
      if (f.kind === 'line') length = f.length;
      else {
        radius = f.radius;
        turn = f.angle;
        length = radius * Math.abs(turn);
      }
    } else {
      const choice = this.rng.weighted(this.weightedCandidates(constraint));
      piece = choice.pieceId;
      kind = choice.kind;
      if (choice.kind === 'line') length = choice.length;
      else {
        radius = this.rng.pick(CURVE_RADII);
        turn = choice.turn;
        length = radius * Math.abs(turn);
      }
    }
    // 2. Sa pente douce, vers une hauteur cible propre au biome (≤ 4 %).
    const y0 = this.y;
    const y1 = constraint.level || feature ? y0 : this.nextElevation(length);
    const meta = {
      ...(feature ? { feature } : {}),
      piece,
      index: this.index++,
      biome: this.biomeId,
      startS: this.lineS,
      transition: this.transition,
      y0,
      y1,
    };
    const segment: Segment =
      kind === 'line'
        ? lineSegment(this.current, length, meta)
        : arcSegment(this.current, radius, turn, meta);
    this.y = y1;
    this.current.x = segment.end.x;
    this.current.z = segment.end.z;
    this.current.heading = segment.end.heading;
    this.lineS += segment.length;
    // Pas de pont ni de tunnel collé au bout du quai (le train s'y arrête souvent un peu après).
    if (feature === 'station') this.nextFeatureS = Math.max(this.nextFeatureS, this.lineS + 40);
    return segment;
  }

  /** Voie ordinaire entre deux pièces spéciales : propre au biome (la mer), sinon commune. */
  private featureSpacing(): readonly [number, number] {
    return BIOME_DEFS[this.biomeId].featureRules?.spacing ?? FEATURE_SPACING;
  }

  /**
   * Pièce spéciale à placer maintenant, s'il est temps et si le biome en a. Une pièce raboutable
   * (pont de mer) tire aussi sa suite : les suivantes viennent tout de suite après elle.
   */
  private featureHere(c: StepConstraint): FeatureKind | null {
    if (!c.feature || this.lineS < this.nextFeatureS) return null;
    const def = BIOME_DEFS[this.biomeId];
    const table = def.features;
    if (table.length === 0) return null;
    const minY = def.featureRules?.minTrackY;
    if (minY !== undefined && this.y < minY) return null;
    const opening = def.featureRules?.opening;
    if (this.openingDue && opening) {
      // Sans tirage de type : la suite des pièces de la visite reste celle d'avant le port.
      this.openingDue = false;
      this.nextFeatureS =
        this.lineS + FEATURE_LENGTH[opening] + this.featureRng.range(...this.featureSpacing());
      return opening;
    }
    if (this.chainLeft > 0) return this.chained();
    const kind = this.featureRng.weighted(table.map((t) => ({ item: t.kind, weight: t.weight })));
    const links = FEATURE_CHAIN[kind];
    if (links) {
      this.chainKind = kind;
      this.chainLeft = this.featureRng.int(links[0], links[1]);
      this.chainGap = this.featureRng.range(...this.featureSpacing());
      return this.chained();
    }
    this.nextFeatureS =
      this.lineS + FEATURE_LENGTH[kind] + this.featureRng.range(...this.featureSpacing());
    return kind;
  }

  private chained(): FeatureKind {
    const kind = this.chainKind;
    this.chainLeft--;
    this.nextFeatureS =
      this.lineS + FEATURE_LENGTH[kind] + (this.chainLeft > 0 ? 0 : this.chainGap);
    return kind;
  }

  private nextElevation(length: number): number {
    const amplitude = BIOME_DEFS[this.biomeId].trackElevation;
    if (amplitude === 0) this.targetY = 0;
    else if (this.rng.chance(RETARGET_CHANCE)) this.targetY = this.rng.range(-amplitude, amplitude);
    const maxStep = MAX_GRADE * length * 0.95;
    return this.y + clamp(this.targetY - this.y, -maxStep, maxStep);
  }

  private weightedCandidates(c: StepConstraint): readonly WeightedEntry<Candidate>[] {
    this.fill(c, true);
    // Filet de sécurité : si les bornes de cap excluent tout, on garde au moins le cône.
    if (this.table.length === 0) this.fill(c, false);
    if (this.table.length === 0) {
      const straight = this.candidates.find((k) => k.turn === 0) as Candidate;
      this.table.push({ item: straight, weight: 1 });
    }
    return this.table;
  }

  private fill(c: StepConstraint, withBounds: boolean): void {
    const heading = this.current.heading;
    const offset = heading - this.driftAngle;
    this.table.length = 0;
    for (const k of this.candidates) {
      const newOffset = offset + k.turn;
      const newHeading = heading + k.turn;
      if (Math.abs(newOffset) > MAX_OFFSET_FROM_DRIFT + EPS) continue;
      if (withBounds) {
        if (c.minHeading !== undefined && newHeading < c.minHeading - EPS) continue;
        if (c.maxHeading !== undefined && newHeading > c.maxHeading + EPS) continue;
        if (
          c.steerWithin !== undefined &&
          Math.abs(newOffset) > c.steerWithin &&
          Math.abs(newOffset) >= Math.abs(offset)
        ) {
          continue;
        }
      }
      let weight = k.weight;
      if (k.turn !== 0 && Math.abs(offset) > STEER_BACK_FROM) {
        weight *= Math.abs(newOffset) < Math.abs(offset) ? 3 : 0.3;
      }
      this.table.push({ item: k, weight });
    }
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}
