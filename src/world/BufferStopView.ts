import { Group, Mesh, type Material } from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { createBufferStopBase, createBufferStopSpring } from '../models/bufferStop';
import type { Pose2 } from '../track/segments';
import { TRACK_TOP_Y } from '../track/trackMesh';

const BOING_SECONDS = 1.2;

/**
 * Heurtoir au bout de l'historique de la voie : il suit le début du chemin et son ressort
 * fait « boing » (oscillation amortie) quand le train vient le toucher en marche arrière.
 */
export class BufferStopView {
  readonly group = new Group();
  private readonly spring: Mesh;
  private boingTime = BOING_SECONDS;

  constructor(
    material: Material,
    private readonly origin: FloatingOrigin,
  ) {
    const base = new Mesh(createBufferStopBase(), material);
    base.castShadow = true;
    this.spring = new Mesh(createBufferStopSpring(), material);
    this.spring.position.set(0.35, 0.95, 0);
    this.spring.castShadow = true;
    this.group.add(base, this.spring);
    this.group.name = 'bufferStop';
  }

  boing(): void {
    this.boingTime = 0;
  }

  /** `start` = pose du début du chemin ; le ressort fait face au train (vers +s). */
  update(dt: number, start: Readonly<Pose2>, y: number): void {
    // Le tampon du ressort doit toucher l'arrière du dernier wagon, posé au début du chemin.
    this.group.position.set(
      this.origin.toRenderX(start.x - Math.cos(start.heading) * 1.4),
      TRACK_TOP_Y + y,
      this.origin.toRenderZ(start.z + Math.sin(start.heading) * 1.4),
    );
    this.group.rotation.set(0, start.heading, 0);
    if (this.boingTime < BOING_SECONDS) {
      this.boingTime += dt;
      const t = this.boingTime;
      this.spring.scale.x = 1 - 0.35 * Math.exp(-4 * t) * Math.cos(t * 22);
    } else {
      this.spring.scale.x = 1;
    }
  }

  dispose(): void {
    for (const child of this.group.children) (child as Mesh).geometry.dispose();
    this.group.clear();
  }
}
