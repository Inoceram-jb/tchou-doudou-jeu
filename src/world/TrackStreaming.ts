import type { MeshStandardMaterial } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import type { EduSystem } from '../edu/EduSystem';
import { BranchView } from '../track/BranchView';
import type { Junction, Side } from '../track/Junction';
import { JunctionSystem, type JunctionNotice } from '../track/JunctionSystem';
import type { Segment } from '../track/segments';
import { TrackGenerator } from '../track/TrackGenerator';
import type { TrackPath } from '../track/TrackPath';
import { TrackStreamer } from '../track/TrackStreamer';
import type { TrackView } from '../track/TrackView';
import { BIOMES, type BiomeId } from './biomeIds';
import type { FeatureView } from './FeatureView';
import { STATION_RAMP, type TerrainField } from './terrain';
import type { TrackIndex } from './TrackIndex';

/** Ce que la voie construit et prévient dans le monde. */
export interface TrackStreamingHost {
  readonly path: TrackPath;
  readonly index: TrackIndex;
  readonly trackView: TrackView;
  readonly field: TerrainField;
  readonly featureView: FeatureView;
  readonly edu: EduSystem;
  readonly ground: (x: number, z: number) => number;
  /** Aiguillage : approche, choix, verrouillage, sortie (après la caméra et les branches). */
  onJunction(notice: JunctionNotice): void;
}

interface LiveJunction {
  readonly junction: Junction;
  chosen: Side | null;
}

/**
 * La voie en flux : génération par lots devant le train, aiguillages et leurs branches, index
 * de la voie (terrain et décor s'y appuient), tracés des pièces spéciales, bornes et gares.
 */
export class TrackStreaming {
  readonly branchView: BranchView;
  private readonly streamer: TrackStreamer;
  private readonly junctions: JunctionSystem;
  private readonly liveJunctions = new Map<number, LiveJunction>();
  /** Sous-flux à part : la droite de la remise ne décale aucun autre tirage. */
  private readonly homeRng: Rng;
  private homes = 0;
  private cameraRaisedValue = false;
  private junctionsPassedValue = 0;
  private lastChoiceValue: Side | null = null;

  constructor(
    rng: Rng,
    startBiome: BiomeId,
    wood: MeshStandardMaterial,
    origin: FloatingOrigin,
    private readonly host: TrackStreamingHost,
  ) {
    this.homeRng = rng.fork('home');
    this.branchView = new BranchView(wood, origin, (id) => this.onJunctionRecycled(id));
    this.streamer = new TrackStreamer(host.path, {
      generator: new TrackGenerator(rng.fork('track'), { biome: startBiome }),
      junctions: { rng: rng.fork('junctions') },
      stations: { rng: rng.fork('stations') },
      listener: {
        onBatchAdded: (batch) => this.onBatchAdded(batch),
        onBatchRemoved: (batch) => this.onBatchRemoved(batch),
        onJunctionCreated: (j) => this.onJunctionCreated(j),
        onJunctionResolved: (j, side) => this.onJunctionResolved(j, side),
        onJunctionDiscarded: (j) => this.onJunctionDiscarded(j),
        onBatchCut: (old, kept, dropped) => this.onBatchCut(old, kept, dropped),
        onTrackCut: (s, length) => host.edu.onTrackCut(s, length),
      },
    });
    this.junctions = new JunctionSystem(this.streamer, (notice) => {
      this.onJunctionNotice(notice);
      host.onJunction(notice);
    });
  }

  /** Aiguillage en approche : la caméra se lève pour montrer les deux branches. */
  get cameraRaised(): boolean {
    return this.cameraRaisedValue;
  }

  /** Aiguillages franchis depuis le début (fin de session : le prochain mène au dépôt). */
  get junctionsPassed(): number {
    return this.junctionsPassedValue;
  }

  /**
   * Debug et e2e : aiguillages franchis, dernière branche (-1 gauche, 1 droite), en attente, et
   * les biomes de ses branches (indices dans `BIOMES`, -1 sans aiguillage en attente).
   */
  stats(): Record<string, number> {
    const choice = this.lastChoiceValue;
    const pending = this.pendingJunction;
    return {
      junctionsPassed: this.junctionsPassedValue,
      lastChoice: choice === null ? 0 : choice === 'left' ? -1 : 1,
      pendingJunctionS: pending?.s ?? -1,
      pendingLeftBiome: pending ? BIOMES.indexOf(pending.branches.left.biome) : -1,
      pendingRightBiome: pending ? BIOMES.indexOf(pending.branches.right.biome) : -1,
    };
  }

  /** Branches de l'aiguillage en attente (couleurs et biomes), pour la bulle du HUD. */
  get pendingJunction(): Junction | null {
    return this.streamer.pendingJunction;
  }

  /** Biomes rares proposables aux prochains aiguillages (addendum 0.4 §4). */
  setRareBiomes(ids: readonly BiomeId[]): void {
    this.streamer.setRareBiomes(ids);
  }

  /** La voie s'étend devant le train et s'efface derrière lui. */
  stream(frontS: number, tailS: number): void {
    this.streamer.update(frontS, tailS);
  }

  /**
   * Fin de session (addendum 0.1.1, B5) : la voie est coupée à la première jointure après `minS`
   * et s'achève par une droite de `length` m ; renvoie l'abscisse du début de cette droite.
   */
  terminate(minS: number, length: number): number {
    const homeS = this.streamer.terminate(minS, length, this.homeRng.fork(String(this.homes++)));
    this.junctions.cancel();
    return homeS;
  }

  /** Nouvelle session : la voie repart du bout de la remise. */
  resume(): void {
    this.streamer.resume();
  }

  updateJunctions(frontS: number, speed: number): void {
    this.junctions.update(frontS, speed);
  }

  /** Croix ou stick : choisir la branche de l'aiguillage en approche. */
  select(side: Side): void {
    this.junctions.select(side);
  }

  /**
   * Frontière de la voie connue : plus petit x des extrémités encore en croissance
   * (les deux branches d'un aiguillage en attente, sinon la fin du chemin).
   */
  frontierX(): number {
    const pending = this.streamer.pendingJunction;
    if (pending) {
      const l = pending.branches.left.segments.at(-1)?.end.x ?? -Infinity;
      const r = pending.branches.right.segments.at(-1)?.end.x ?? -Infinity;
      return Math.min(l, r);
    }
    return this.host.path.segments.at(-1)?.end.x ?? -Infinity;
  }

  private onJunctionNotice(notice: JunctionNotice): void {
    switch (notice.type) {
      case 'approach':
        this.cameraRaisedValue = true;
        this.branchView.select(notice.id, notice.side);
        break;
      case 'select':
        this.branchView.select(notice.id, notice.side);
        break;
      case 'lock':
        this.lastChoiceValue = notice.side;
        break;
      case 'leave':
        this.cameraRaisedValue = false;
        break;
      case 'pass':
        this.cameraRaisedValue = false;
        this.junctionsPassedValue++;
        break;
    }
  }

  private onJunctionCreated(j: Junction): void {
    const { index, field, featureView } = this.host;
    this.branchView.add(j);
    this.host.edu.onJunction(j.s);
    const sides = ['left', 'right'] as const;
    for (const side of sides) {
      for (const seg of j.branches[side].segments) index.add(seg);
    }
    // En mer, la branche prévisualisée a déjà ses ponts (addendum 0.4, jalon C).
    for (const side of sides) {
      for (const seg of j.branches[side].segments) {
        if (!seg.feature) continue;
        field.addCourses(seg);
        featureView.add(seg, field.coursesOf(seg), this.host.ground);
      }
    }
    this.liveJunctions.set(j.id, { junction: j, chosen: null });
  }

  /** Une branche prévisualisée quitte la voie connue (abandonnée, ou fin de session). */
  private dropBranch(segments: readonly Segment[]): void {
    const { index, field, featureView } = this.host;
    for (const seg of segments) {
      index.remove(seg);
      field.removeCourses(seg);
      featureView.remove(seg);
    }
  }

  private onJunctionResolved(j: Junction, chosen: Side): void {
    this.branchView.resolve(j.id, chosen);
    const live = this.liveJunctions.get(j.id);
    if (live) live.chosen = chosen;
  }

  /** La branche abandonnée disparaît : elle sort de l'index de la voie. */
  private onJunctionRecycled(id: number): void {
    const live = this.liveJunctions.get(id);
    if (!live) return;
    const other: Side = live.chosen === 'left' ? 'right' : 'left';
    this.dropBranch(live.junction.branches[other].segments);
    this.liveJunctions.delete(id);
  }

  private onBatchAdded(batch: readonly Segment[]): void {
    const { path, index, field, featureView, edu } = this.host;
    const first = path.segmentCount - batch.length;
    this.host.trackView.addBatch(batch, path.startOf(first));
    for (const seg of batch) index.add(seg);
    // Les tracés (route, rivière, vallée) se calculent une fois tout le lot indexé, et leurs
    // rubans se posent une fois tous les tracés et gares du lot connus du terrain.
    for (const seg of batch) if (seg.feature) field.addCourses(seg);
    for (const seg of batch) {
      if (seg.feature) featureView.add(seg, field.coursesOf(seg), this.host.ground);
    }
    // Une gare change le sol jusqu'à `STATION_RAMP` m de ses bouts : les rubans déjà posés là,
    // venus d'un lot précédent, suivent (0.7 D3, la route coupée au passage à niveau).
    for (const seg of batch) {
      if (seg.feature !== 'station') continue;
      featureView.refreshNear(seg.startS - STATION_RAMP, seg.startS + seg.length + STATION_RAMP);
    }
    // Bornes et gares, une fois le terrain de leurs abords connu.
    batch.forEach((seg, k) => edu.onSegmentAdded(seg, path.startOf(first + k)));
  }

  private onBatchRemoved(batch: readonly Segment[]): void {
    this.host.trackView.removeBatch(batch);
    this.dropSegments(batch);
  }

  /** Fin de session : un lot raccourci garde son maillage pour ce qu'il reste de voie. */
  private onBatchCut(
    old: readonly Segment[],
    kept: readonly Segment[],
    dropped: readonly Segment[],
  ): void {
    this.host.trackView.removeBatch(old);
    this.host.trackView.addBatch(kept, (kept[0] as Segment).startS);
    this.dropSegments(dropped);
  }

  private dropSegments(segments: readonly Segment[]): void {
    const { index, field, featureView, edu } = this.host;
    for (const seg of segments) {
      index.remove(seg);
      field.removeCourses(seg);
      featureView.remove(seg);
      edu.onSegmentRemoved(seg);
    }
  }

  /** Fin de session : l'aiguillage en attente disparaît avec ses deux branches. */
  private onJunctionDiscarded(j: Junction): void {
    for (const side of ['left', 'right'] as const) this.dropBranch(j.branches[side].segments);
    this.liveJunctions.delete(j.id);
    this.branchView.discard(j.id);
  }
}
