import { newPose, type Segment } from '../track/segments';

/** Écart entre deux échantillons de voie (erreur de distance ≤ 0,75 m sur la voie). */
const SAMPLE_STEP = 1.5;
/** Échantillons grossiers pour les requêtes lointaines (biome d'un point). */
const COARSE_STEP = 8;
const CELL = 12;

interface Sample {
  readonly x: number;
  readonly z: number;
  readonly seg: Segment;
  readonly u: number;
}

export interface TrackHit {
  distance: number;
  segment: Segment;
  /** Abscisse locale dans le segment. */
  u: number;
}

const cellKey = (cx: number, cz: number): number => (cx + 50_000) * 100_000 + (cz + 50_000);

/**
 * Index spatial de la voie connue (chemin + branches d'aiguillage visibles) : point de voie le
 * plus proche, pour aplatir le terrain, éloigner le décor et connaître le biome d'un point.
 */
export class TrackIndex {
  private readonly cells = new Map<number, Sample[]>();
  private readonly bySegment = new Map<Segment, { fine: Sample[]; coarse: Sample[] }>();
  private readonly coarse = new Set<Sample>();
  private readonly hit: TrackHit = { distance: 0, segment: null as unknown as Segment, u: 0 };

  get segmentCount(): number {
    return this.bySegment.size;
  }

  has(seg: Segment): boolean {
    return this.bySegment.has(seg);
  }

  add(seg: Segment): void {
    if (this.bySegment.has(seg)) return;
    const fine: Sample[] = [];
    const coarse: Sample[] = [];
    const p = newPose();
    const steps = Math.max(1, Math.ceil(seg.length / SAMPLE_STEP));
    for (let k = 0; k <= steps; k++) {
      const u = (seg.length * k) / steps;
      seg.sample(u, p);
      const s: Sample = { x: p.x, z: p.z, seg, u };
      fine.push(s);
      const key = cellKey(Math.floor(p.x / CELL), Math.floor(p.z / CELL));
      const cell = this.cells.get(key);
      if (cell) cell.push(s);
      else this.cells.set(key, [s]);
    }
    const coarseSteps = Math.max(1, Math.ceil(seg.length / COARSE_STEP));
    for (let k = 0; k <= coarseSteps; k++) {
      const u = (seg.length * k) / coarseSteps;
      seg.sample(u, p);
      const s: Sample = { x: p.x, z: p.z, seg, u };
      coarse.push(s);
      this.coarse.add(s);
    }
    this.bySegment.set(seg, { fine, coarse });
  }

  remove(seg: Segment): void {
    const entry = this.bySegment.get(seg);
    if (!entry) return;
    for (const s of entry.fine) {
      const key = cellKey(Math.floor(s.x / CELL), Math.floor(s.z / CELL));
      const cell = this.cells.get(key);
      if (!cell) continue;
      const kept = cell.filter((c) => c.seg !== seg);
      if (kept.length > 0) this.cells.set(key, kept);
      else this.cells.delete(key);
    }
    for (const s of entry.coarse) this.coarse.delete(s);
    this.bySegment.delete(seg);
  }

  /** Point de voie le plus proche à moins de `maxDistance`, ou `null` (objet réutilisé). */
  /** Point de voie le plus proche à moins de `maxDistance`, en ignorant `exclude` s'il est donné. */
  nearest(x: number, z: number, maxDistance: number, exclude?: Segment): TrackHit | null {
    const r = Math.ceil(maxDistance / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    // Distances au carré dans la boucle (Math.hypot y est lent).
    let best = maxDistance * maxDistance;
    let found: Sample | null = null;
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const cell = this.cells.get(cellKey(cx + i, cz + j));
        if (!cell) continue;
        for (const s of cell) {
          if (s.seg === exclude) continue;
          const dx = s.x - x;
          const dz = s.z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 <= best) {
            best = d2;
            found = s;
          }
        }
      }
    }
    return found ? this.fill(found, Math.sqrt(best)) : null;
  }

  /**
   * Plus petite valeur de `f(segment, u, distance)` sur les échantillons de voie à moins de
   * `maxDistance` de (x, z) ; `empty` s'il n'y en a aucun. N'alloue rien et laisse l'objet de
   * `nearest` intact.
   */
  minOver(
    x: number,
    z: number,
    maxDistance: number,
    f: (seg: Segment, u: number, distance: number) => number,
    empty: number,
  ): number {
    const r = Math.ceil(maxDistance / CELL);
    const cx = Math.floor(x / CELL);
    const cz = Math.floor(z / CELL);
    const max2 = maxDistance * maxDistance;
    let min = empty;
    for (let i = -r; i <= r; i++) {
      for (let j = -r; j <= r; j++) {
        const cell = this.cells.get(cellKey(cx + i, cz + j));
        if (!cell) continue;
        for (const s of cell) {
          const dx = s.x - x;
          const dz = s.z - z;
          const d2 = dx * dx + dz * dz;
          if (d2 > max2) continue;
          const v = f(s.seg, s.u, Math.sqrt(d2));
          if (v < min) min = v;
        }
      }
    }
    return min;
  }

  /** Point de voie le plus proche à n'importe quelle distance (échantillons grossiers). */
  nearestAny(x: number, z: number): TrackHit | null {
    let best = Infinity;
    let found: Sample | null = null;
    for (const s of this.coarse) {
      const d = Math.hypot(s.x - x, s.z - z);
      if (d < best) {
        best = d;
        found = s;
      }
    }
    return found ? this.fill(found, best) : null;
  }

  /** Segments dont au moins un échantillon tombe dans le rectangle [x0, x1[ × [z0, z1[. */
  segmentsIn(x0: number, z0: number, x1: number, z1: number): Set<Segment> {
    const out = new Set<Segment>();
    for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
      for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) {
        for (const s of this.cells.get(cellKey(cx, cz)) ?? []) {
          if (s.x >= x0 && s.x < x1 && s.z >= z0 && s.z < z1) out.add(s.seg);
        }
      }
    }
    return out;
  }

  private fill(s: Sample, distance: number): TrackHit {
    this.hit.distance = distance;
    this.hit.segment = s.seg;
    this.hit.u = s.u;
    return this.hit;
  }
}
