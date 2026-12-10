import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  PointsMaterial,
  type Texture,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import type { Rng } from '../core/Rng';
import { createHaloTexture } from '../sky/HaloView';
import { FIREFLY_COUNT, FireflyField, type FireflyPoint } from './fireflies';

const FIREFLY_COLOR = new Color('#D8FF7A');

/**
 * Lucioles (GDD §6.3, §6.4) : une série de points additifs (1 draw call), invisible hors de
 * la forêt et le jour. Le sol sous chaque luciole n'est relu que lorsqu'elle change de case.
 */
export class FireflyView {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly field: FireflyField;
  private readonly positions = new Float32Array(FIREFLY_COUNT * 3);
  private readonly colors = new Float32Array(FIREFLY_COUNT * 3);
  private readonly ground = new Float32Array(FIREFLY_COUNT);
  private readonly cells = new Float64Array(FIREFLY_COUNT).fill(Number.NaN);
  private readonly texture: Texture;
  private readonly p: FireflyPoint = { x: 0, z: 0, glow: 0, cell: 0 };
  private t = 0;

  constructor(rng: Rng) {
    this.field = new FireflyField(rng);
    this.texture = createHaloTexture(32);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    this.points = new Points(
      geometry,
      new PointsMaterial({
        map: this.texture,
        size: 0.9,
        sizeAttenuation: true,
        vertexColors: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        fog: false,
      }),
    );
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.name = 'fireflies';
  }

  /** `strength` : `fireflyStrength(forêt, nuit)` ; (cx, cz) : la loco, en absolu. */
  update(
    dt: number,
    strength: number,
    cx: number,
    cz: number,
    origin: FloatingOrigin,
    groundAt: (x: number, z: number) => number,
  ): void {
    this.points.visible = strength > 0.01;
    if (!this.points.visible) return;
    this.t += dt;
    const p = this.p;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      this.field.position(i, this.t, cx, cz, p);
      if (p.cell !== this.cells[i]) {
        this.cells[i] = p.cell;
        this.ground[i] = groundAt(p.x, p.z);
      }
      const k = i * 3;
      this.positions[k] = origin.toRenderX(p.x);
      this.positions[k + 1] = (this.ground[i] as number) + this.field.height(i, this.t);
      this.positions[k + 2] = origin.toRenderZ(p.z);
      const glow = (0.15 + 0.85 * p.glow) * strength;
      this.colors[k] = FIREFLY_COLOR.r * glow;
      this.colors[k + 1] = FIREFLY_COLOR.g * glow;
      this.colors[k + 2] = FIREFLY_COLOR.b * glow;
    }
    const geometry = this.points.geometry;
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.texture.dispose();
  }
}
