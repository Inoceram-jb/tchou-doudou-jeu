import type { Rng } from '../core/Rng';
import type { AgentCrowd } from '../life/AgentCrowd';
import { spawnChunkAgents } from '../life/population';
import { newPose, type Segment } from '../track/segments';
import type { TrackPath } from '../track/TrackPath';
import type { VehiclePose } from '../train/Consist';
import { placeChunkDecor } from './chunkDecor';
import { CHUNK_SIZE, desiredChunks, FRONTIER_MARGIN, parseChunkKey } from './chunks';
import type { DecorView } from './DecorView';
import type { TerrainField } from './terrain';
import type { TerrainView } from './TerrainView';
import type { TrackIndex } from './TrackIndex';
import type { TrackStreaming } from './TrackStreaming';

/** Chunks construits par frame (le reste attend son tour, loin dans le brouillard). */
const CHUNK_BUDGET = 2;
const CHUNK_REFRESH_SECONDS = 0.25;
const CHUNK_SAMPLE_STEP = 16;

/** Ce que les chunks lisent et remplissent dans le monde. */
export interface ChunkStreamingHost {
  readonly path: TrackPath;
  readonly track: TrackStreaming;
  readonly field: TerrainField;
  readonly index: TrackIndex;
  readonly terrainView: TerrainView;
  readonly decorView: DecorView;
  readonly crowd: AgentCrowd;
  locoPose(): VehiclePose;
}

/**
 * Le paysage par chunks, le long de la voie : terrain, décor (sous-flux `decor`) et animaux
 * (sous-flux `agents`) de chaque chunk, construits par ordre de distance à la loco.
 */
export class ChunkStreaming {
  private queue: string[] = [];
  private timer = 0;
  private frozen = false;
  /** Chunks à refaire : la voie autour d'eux a changé depuis leur construction. */
  private readonly stale = new Set<string>();
  private readonly decorRng: Rng;
  private readonly agentRng: Rng;

  constructor(
    rng: Rng,
    private readonly host: ChunkStreamingHost,
  ) {
    this.decorRng = rng.fork('decor');
    this.agentRng = rng.fork('agents');
  }

  /** Chunks en attente de construction (debug). */
  get queueLength(): number {
    return this.queue.length;
  }

  /** Premier paysage construit d'un coup, avant la première image. */
  buildAll(): void {
    this.refresh();
    this.build(Infinity);
  }

  update(dt: number): void {
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = CHUNK_REFRESH_SECONDS;
      this.refresh();
    }
    this.build(CHUNK_BUDGET);
  }

  /**
   * Fin de session : la voie est coupée à partir de `fromX` (elle finit à la remise). Le paysage
   * reste tel quel, et les chunks que la voie retirée traversait sont refaits sans elle.
   */
  trackCut(fromX: number): void {
    this.frozen = true;
    this.markStale(fromX);
  }

  /** Nouvelle session : la voie repart de `fromX` ; le paysage devant est refait autour d'elle. */
  trackResumed(fromX: number): void {
    this.frozen = false;
    this.markStale(fromX);
  }

  private markStale(fromX: number): void {
    const { terrainView, field } = this.host;
    for (const key of terrainView.keys()) {
      const [cx] = parseChunkKey(key);
      if ((cx + 1) * CHUNK_SIZE > fromX - FRONTIER_MARGIN) this.stale.add(key);
    }
    field.trimCache(0);
    this.timer = 0;
  }

  private byDistance(keys: Iterable<string>): string[] {
    const loco = this.host.locoPose();
    const distance = (key: string): number => {
      const [cx, cz] = parseChunkKey(key);
      return Math.hypot((cx + 0.5) * CHUNK_SIZE - loco.x, (cz + 0.5) * CHUNK_SIZE - loco.z);
    };
    return [...keys].sort((a, b) => distance(a) - distance(b));
  }

  private drop(key: string): void {
    const { terrainView, decorView, crowd } = this.host;
    terrainView.remove(key);
    decorView.removeBatch(`c:${key}`);
    crowd.remove(key);
  }

  /** Recalcule les chunks voulus : couloir de ±150 m autour de la voie, derrière la frontière. */
  private refresh(): void {
    const { path, track, terrainView, field } = this.host;
    if (this.frozen) {
      this.queue = this.byDistance(this.stale);
      return;
    }
    const samples: { x: number; z: number }[] = [];
    const p = newPose();
    const lists: (readonly Segment[])[] = [path.segments, ...track.branchView.knownSegments()];
    for (const segments of lists) {
      for (const seg of segments) {
        for (let u = 0; u <= seg.length; u += CHUNK_SAMPLE_STEP) {
          seg.sample(u, p);
          samples.push({ x: p.x, z: p.z });
        }
      }
    }
    const desired = desiredChunks(samples, track.frontierX());
    for (const key of [...terrainView.keys()]) {
      if (!desired.has(key)) {
        this.drop(key);
        this.stale.delete(key);
      }
    }
    this.queue = this.byDistance(
      [...desired].filter((key) => !terrainView.has(key) || this.stale.has(key)),
    );
    field.trimCache();
  }

  private build(budget: number): void {
    const { field, index, terrainView, decorView, crowd } = this.host;
    let built = 0;
    while (built < budget && this.queue.length > 0) {
      const key = this.queue.shift() as string;
      if (terrainView.has(key)) {
        if (!this.stale.has(key)) continue;
        // Chunk bâti autour d'une voie qui a changé : refait dans la même image (pas de trou).
        this.drop(key);
      }
      this.stale.delete(key);
      const [cx, cz] = parseChunkKey(key);
      terrainView.build(key);
      const decor = placeChunkDecor(this.decorRng, cx, cz, field, index);
      decorView.addBatch(`c:${key}`, decor);
      // Les hiboux se perchent sur les arbres et les champignons de ce décor.
      crowd.add(key, spawnChunkAgents(this.agentRng, cx, cz, field, index, decor));
      built++;
    }
  }
}
