import type { Rng } from '../core/Rng';
import type { BaseColor } from '../models/palette';
import type { BiomeId } from '../world/biomeIds';
import { BASE_BIOMES, BIOME_DEFS, RARE_BANDS } from '../world/biomes';
import type { Branch, Junction, Side } from './Junction';
import { drawJunction, RareBiomeOffer } from './junctionDraw';
import { FEATURE_LENGTH } from './PieceCatalog';
import type { Segment } from './segments';
import { MAX_DRIFT, TrackGenerator, type StepConstraint } from './TrackGenerator';
import type { TrackPath } from './TrackPath';

const deg = (d: number): number => (d * Math.PI) / 180;

/** GDD §5.3 : ≈ 400 m générés devant, 300 m d'historique conservés derrière la queue. */
export const AHEAD_METERS = 400;
export const HISTORY_METERS = 300;
/** Les segments vont par lots : un lot = un maillage de voie (moins de draw calls). */
export const BATCH_SIZE = 6;
/** Longueur prévisualisée de chaque branche d'un aiguillage en attente de choix. */
export const BRANCH_PREVIEW_METERS = 300;
/** Premier aiguillage assez tôt pour que l'enfant en rencontre un dans la première minute. */
export const FIRST_JUNCTION: readonly [number, number] = [250, 400];
/** GDD §5.4 : un aiguillage toutes les 45 à 90 s à vitesse moyenne (8 m/s). */
export const JUNCTION_SPACING: readonly [number, number] = [360, 720];
const PREPARE_METERS = 60;
/** GDD §5.8 : une gare toutes les 2 à 3 min (1 000 à 1 500 m à 8 m/s), la première assez tôt. */
export const FIRST_STATION: readonly [number, number] = [450, 650];
export const STATION_SPACING: readonly [number, number] = [1000, 1500];
/** Voie libre entre une gare et la pointe d'un aiguillage (arrêt au calme). */
const STATION_JUNCTION_GAP = 80;
const MAX_JUNCTION_OFFSET = deg(25);
const SWITCH_ANGLE = deg(22.5);
const SWITCH_RADIUS = 30;
/** Aucune pièce spéciale ne commence là où elle empiéterait sur la préparation d'un aiguillage. */
const FEATURE_FREE_METERS = PREPARE_METERS + Math.max(...Object.values(FEATURE_LENGTH));
const FREE_STEP: StepConstraint = { feature: true };
const STATION_STEP: StepConstraint = { station: true };
const PREPARE_STEP: StepConstraint = { steerWithin: MAX_JUNCTION_OFFSET };
const PLAIN_STEP: StepConstraint = {};

export interface StreamerListener {
  onBatchAdded?(batch: readonly Segment[]): void;
  onBatchRemoved?(batch: readonly Segment[]): void;
  onJunctionCreated?(junction: Junction): void;
  onJunctionResolved?(junction: Junction, chosen: Side): void;
  /** Fin de session : l'aiguillage en attente disparaît avec ses deux branches. */
  onJunctionDiscarded?(junction: Junction): void;
  /** Fin de session : le lot `old` est raccourci en `kept` ; `dropped` quitte la voie. */
  onBatchCut?(old: readonly Segment[], kept: readonly Segment[], dropped: readonly Segment[]): void;
  /** Fin de session : la voie est coupée en `s` ; sa dernière droite (`length` m) va suivre. */
  onTrackCut?(s: number, length: number): void;
}

export interface StreamerOptions {
  readonly generator: TrackGenerator;
  readonly listener?: StreamerListener;
  /** Sans cette option, la voie n'a pas d'aiguillage. */
  readonly junctions?: { readonly rng: Rng };
  /** Sans cette option, la voie n'a pas de gare. */
  readonly stations?: { readonly rng: Rng };
}

/**
 * Étend le chemin devant le train, place les aiguillages et recycle l'historique, lot par lot.
 * À un aiguillage, la voie s'arrête à la pointe : deux branches sont prévisualisées sur 300 m,
 * puis `resolve(côté)` ajoute la branche choisie au chemin et la génération repart d'elle.
 */
export class TrackStreamer {
  private generator: TrackGenerator;
  private readonly listener: StreamerListener;
  private readonly batches: Segment[][] = [];
  private pending: Junction | null = null;
  private ended = false;
  private junctionCount = 0;
  private readonly rare = new RareBiomeOffer(RARE_BANDS);
  private nextJunctionS: number;
  private nextStationS: number;

  constructor(
    private readonly path: TrackPath,
    private readonly options: StreamerOptions,
  ) {
    this.generator = options.generator;
    this.listener = options.listener ?? {};
    const rng = options.junctions?.rng;
    this.nextJunctionS = rng ? rng.fork('spacing:start').range(...FIRST_JUNCTION) : Infinity;
    this.nextStationS = options.stations ? options.stations.rng.range(...FIRST_STATION) : Infinity;
  }

  /** Aiguillage en attente de choix (la voie s'arrête à sa pointe), ou `null`. */
  get pendingJunction(): Junction | null {
    return this.pending;
  }

  update(frontS: number, tailS: number): void {
    this.extend(frontS + AHEAD_METERS);
    this.trim(tailS - HISTORY_METERS);
  }

  /** Ajoute la branche choisie au chemin ; la génération continue à partir d'elle. */
  resolve(side: Side): void {
    const junction = this.pending;
    const rng = this.options.junctions?.rng;
    if (!junction || !rng) return;
    const branch = junction.branches[side];
    this.generator = branch.generator;
    this.pending = null;
    this.nextJunctionS = junction.s + rng.fork(`spacing:${junction.id}`).range(...JUNCTION_SPACING);
    // Les vues reprennent d'abord la branche à leur compte, puis reçoivent ses lots de chemin.
    this.listener.onJunctionResolved?.(junction, side);
    let batch: Segment[] = [];
    for (const seg of branch.segments) {
      this.path.append(seg);
      batch.push(seg);
      if (batch.length === BATCH_SIZE) {
        this.emitBatch(batch);
        batch = [];
      }
    }
    if (batch.length > 0) this.emitBatch(batch);
  }

  /** La voie s'achève (fin de session) : plus rien ne s'ajoute devant. */
  get terminated(): boolean {
    return this.ended;
  }

  /**
   * Fin de session (addendum 0.1.1, B5) : la voie est coupée à la première jointure après
   * `minS` et s'achève par une droite à plat de `length` mètres (la remise s'aligne dessus).
   * Un aiguillage en attente disparaît. Renvoie l'abscisse du début de cette droite.
   */
  terminate(minS: number, length: number, rng: Rng): number {
    if (this.ended) return this.path.endS - length;
    const junction = this.pending;
    if (junction) {
      this.pending = null;
      this.listener.onJunctionDiscarded?.(junction);
    }
    this.nextJunctionS = Infinity;
    this.nextStationS = Infinity;
    this.extend(minS);
    this.ended = true;
    const path = this.path;
    let keep = 1;
    while (keep < path.segmentCount && path.startOf(keep) < minS) keep++;
    this.cutBatches(path.segmentCount - keep);
    path.truncate(keep);
    const last = path.segments[keep - 1] as Segment;
    this.generator = new TrackGenerator(rng, {
      pose: last.end,
      drift: Math.min(MAX_DRIFT, Math.max(-MAX_DRIFT, last.end.heading)),
      index: last.index + 1,
      biome: last.biome,
      s: path.endS,
      transition: last.transition,
      elevation: last.y1,
    });
    const homeS = path.endS;
    this.listener.onTrackCut?.(homeS, length);
    const home = this.generator.next({
      force: { piece: 'HOME', kind: 'line', length },
      level: true,
    });
    path.append(home);
    this.emitBatch([home]);
    return homeS;
  }

  /** Nouvelle session : la voie repart du bout de la droite de la remise. */
  resume(): void {
    if (!this.ended) return;
    this.ended = false;
    const end = this.path.endS;
    if (this.options.junctions) this.nextJunctionS = end + FIRST_JUNCTION[0];
    if (this.options.stations) this.nextStationS = end + FIRST_STATION[0];
  }

  /**
   * Biomes rares proposables (débloqués), redonnés chaque seconde par les surprises : le premier
   * appel donne l'état chargé ; un biome nouveau ensuite est proposé à coup sûr (`RareBiomeOffer`).
   * Un aiguillage déjà généré n'en tient pas compte.
   */
  setRareBiomes(ids: readonly BiomeId[]): void {
    this.rare.set(ids);
  }

  /** Retire les `count` derniers segments des lots (le dernier lot touché est raccourci). */
  private cutBatches(count: number): void {
    while (count > 0) {
      const batch = this.batches.pop() as Segment[];
      if (batch.length <= count) {
        count -= batch.length;
        this.listener.onBatchRemoved?.(batch);
        continue;
      }
      const kept = batch.slice(0, batch.length - count);
      this.batches.push(kept);
      this.listener.onBatchCut?.(batch, kept, batch.slice(kept.length));
      count = 0;
    }
  }

  private extend(untilS: number): void {
    while (!this.pending && !this.ended && this.path.endS < untilS) {
      const batch: Segment[] = [];
      while (batch.length < BATCH_SIZE) {
        if (this.path.endS >= this.nextJunctionS && this.headingReady()) {
          if (batch.length > 0) this.emitBatch(batch);
          this.createJunction();
          return;
        }
        const toJunction = this.nextJunctionS - this.path.endS;
        // La gare passe avant l'aiguillage suivant, qui est repoussé après le quai.
        const station = this.path.endS >= this.nextStationS;
        const seg = this.generator.next(
          station
            ? STATION_STEP
            : toJunction <= PREPARE_METERS
              ? PREPARE_STEP
              : toJunction <= FEATURE_FREE_METERS
                ? PLAIN_STEP
                : FREE_STEP,
        );
        if (station) this.afterStation(seg);
        this.path.append(seg);
        batch.push(seg);
      }
      this.emitBatch(batch);
    }
  }

  /** Prochaine gare ; l'aiguillage suivant laisse de la place après le quai. */
  private afterStation(seg: Segment): void {
    const end = seg.startS + seg.length;
    const rng = this.options.stations?.rng as Rng;
    this.nextStationS = end + rng.range(...STATION_SPACING);
    this.nextJunctionS = Math.max(this.nextJunctionS, end + STATION_JUNCTION_GAP);
  }

  private headingReady(): boolean {
    const g = this.generator;
    return Math.abs(g.pose.heading - g.drift) <= MAX_JUNCTION_OFFSET;
  }

  private createJunction(): void {
    const rng = this.options.junctions?.rng as Rng;
    const id = this.junctionCount++;
    const current = this.generator.biome;
    const y = this.generator.elevation;
    const { first, second, other, keepLeft } = drawJunction(
      rng,
      id,
      current,
      BASE_BIOMES,
      this.rare,
      (b) => y >= (BIOME_DEFS[b].entryMinY ?? -Infinity),
    );
    const junction: Junction = {
      id,
      s: this.path.endS,
      pose: { ...this.generator.pose },
      y: this.generator.elevation,
      branches: {
        left: this.previewBranch(id, 'left', first, keepLeft ? current : other),
        right: this.previewBranch(id, 'right', second, keepLeft ? other : current),
      },
    };
    this.pending = junction;
    this.listener.onJunctionCreated?.(junction);
  }

  /**
   * Branche prévisualisée : courbe d'aiguillage de 22,5°, droite de 16 m, puis voie libre qui
   * ne revient jamais vers l'autre branche (cap borné par celui de la pointe).
   */
  private previewBranch(id: number, side: Side, color: BaseColor, biome: BiomeId): Branch {
    const rng = this.options.junctions?.rng as Rng;
    const h0 = this.generator.pose.heading;
    const sign = side === 'left' ? 1 : -1;
    const gen = this.generator.fork(rng.fork(`junction:${id}:${side}`), { biome });
    const segments: Segment[] = [
      gen.next({
        force: { piece: 'SWITCH', kind: 'arc', angle: sign * SWITCH_ANGLE, radius: SWITCH_RADIUS },
      }),
      gen.next({ force: { piece: 'STRAIGHT_16', kind: 'line', length: 16 } }),
    ];
    const bound: StepConstraint = side === 'left' ? { minHeading: h0 } : { maxHeading: h0 };
    // En mer seulement (addendum 0.4, jalon C), des ponts dès 110 m dans la branche, et jamais
    // dans les 108 m avant la pointe suivante (au plus tôt 360 m après celle-ci).
    const from = BIOME_DEFS[biome].featureRules?.inBranchFrom ?? Infinity;
    const until = JUNCTION_SPACING[0] - FEATURE_FREE_METERS;
    const withFeatures: StepConstraint = { ...bound, feature: true };
    let length = segments.reduce((sum, s) => sum + s.length, 0);
    while (length < BRANCH_PREVIEW_METERS) {
      const seg = gen.next(length >= from && length <= until ? withFeatures : bound);
      segments.push(seg);
      length += seg.length;
    }
    return { side, color, biome, segments, generator: gen };
  }

  private emitBatch(batch: Segment[]): void {
    this.batches.push(batch);
    this.listener.onBatchAdded?.(batch);
  }

  private trim(keepFromS: number): void {
    while (this.batches.length > 1) {
      const first = this.batches[0] as Segment[];
      let end = this.path.startS;
      for (const seg of first) end += seg.length;
      if (end > keepFromS) return;
      this.path.trimBefore(end);
      this.batches.shift();
      this.listener.onBatchRemoved?.(first);
    }
  }
}
