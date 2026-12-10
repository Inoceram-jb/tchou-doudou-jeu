import { Group, Mesh, type BufferGeometry, type Material } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { Pool } from '../core/Pool';
import type { Segment } from './segments';
import { createTrackGeometry, fillTrackGeometry } from './trackMesh';

/** 6 segments × 21 anneaux au plus (courbe de 45° de rayon 40 m), plus une marge. */
const MAX_RINGS_PER_BATCH = 140;

interface LiveBatch {
  readonly mesh: Mesh<BufferGeometry, Material>;
  readonly anchorX: number;
  readonly anchorZ: number;
  readonly segments: readonly Segment[];
  readonly startS: number;
}

/**
 * Rendu de la voie en bois : un maillage par lot de segments, recyclé dans un pool
 * (les tampons préalloués sont réécrits, jamais réalloués).
 */
export class TrackView {
  readonly group = new Group();
  private readonly pool: Pool<Mesh<BufferGeometry, Material>>;
  private readonly live = new Map<number, LiveBatch>();
  private rainbow = false;

  get rainbowOn(): boolean {
    return this.rainbow;
  }

  constructor(
    material: Material,
    private readonly origin: FloatingOrigin,
  ) {
    this.group.name = 'track';
    this.pool = new Pool(() => {
      const mesh = new Mesh(createTrackGeometry(MAX_RINGS_PER_BATCH), material);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      return mesh;
    });
  }

  get liveBatches(): number {
    return this.live.size;
  }

  addBatch(batch: readonly Segment[], startS: number): void {
    const first = batch[0];
    if (!first) return;
    const mesh = this.pool.acquire();
    const anchorX = first.start.x;
    const anchorZ = first.start.z;
    fillTrackGeometry(mesh.geometry, batch, anchorX, anchorZ, startS, this.rainbow);
    const entry = { mesh, anchorX, anchorZ, segments: batch, startS };
    this.place(entry);
    this.live.set(first.index, entry);
    this.group.add(mesh);
  }

  removeBatch(batch: readonly Segment[]): void {
    const first = batch[0];
    const entry = first ? this.live.get(first.index) : undefined;
    if (!first || !entry) return;
    this.group.remove(entry.mesh);
    this.live.delete(first.index);
    this.pool.release(entry.mesh);
  }

  /** Voie arc-en-ciel (surprise, option du menu parent) : la voie déjà posée est repeinte. */
  setRainbow(on: boolean): void {
    if (on === this.rainbow) return;
    this.rainbow = on;
    for (const e of this.live.values()) {
      fillTrackGeometry(e.mesh.geometry, e.segments, e.anchorX, e.anchorZ, e.startS, on);
    }
  }

  onOriginShift(): void {
    for (const entry of this.live.values()) this.place(entry);
  }

  dispose(): void {
    for (const entry of this.live.values()) entry.mesh.geometry.dispose();
    this.live.clear();
    this.group.clear();
  }

  private place(entry: LiveBatch): void {
    entry.mesh.position.set(
      this.origin.toRenderX(entry.anchorX),
      0,
      this.origin.toRenderZ(entry.anchorZ),
    );
    entry.mesh.updateMatrix();
  }
}
