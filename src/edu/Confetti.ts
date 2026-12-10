import { BufferAttribute, BufferGeometry, Color, Points, PointsMaterial } from 'three';
import type { Rng } from '../core/Rng';
import { BASE_COLORS, PALETTE } from '../models/palette';

const GRAVITY = 6;
const HIDDEN_Y = -1e5;

/**
 * Confettis et petits feux d'artifice (GDD §18 : célébrations aux 6 couleurs) : un nuage de
 * points recyclés, un seul draw call, aucune allocation après la construction. Coordonnées de
 * rendu ; `shift` suit le recentrage du monde.
 */
export class Confetti {
  readonly points: Points;
  private readonly position: Float32Array;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly drag: Float32Array;
  private readonly colors: Float32Array;
  private next = 0;
  private alive = 0;
  private spawned = 0;
  private readonly palette = BASE_COLORS.map((c) => new Color(PALETTE[c]));

  constructor(
    private readonly rng: Rng,
    private readonly capacity = 700,
  ) {
    this.position = new Float32Array(capacity * 3).fill(HIDDEN_Y);
    this.velocity = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.colors = new Float32Array(capacity * 3).fill(1);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.position, 3));
    geometry.setAttribute('color', new BufferAttribute(this.colors, 3));
    this.points = new Points(
      geometry,
      new PointsMaterial({ size: 0.42, vertexColors: true, sizeAttenuation: true }),
    );
    this.points.frustumCulled = false;
    this.points.name = 'confetti';
  }

  get liveCount(): number {
    return this.alive;
  }

  /** Morceaux lancés depuis le début, retombés compris (e2e : une gerbe brève reste vue). */
  get spawnedCount(): number {
    return this.spawned;
  }

  /** Gerbe de confettis en (x, y, z) : `count` morceaux lancés vers le haut. */
  burst(x: number, y: number, z: number, count = 90, speed = 5): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng.range(0, Math.PI * 2);
      const up = this.rng.range(0.4, 1);
      const v = speed * this.rng.range(0.4, 1);
      this.spawn(x, y, z, Math.cos(a) * v * 0.7, up * v, Math.sin(a) * v * 0.7, 2.6, 1.2);
    }
  }

  /** Bouquet de feu d'artifice en (x, y, z) : une sphère d'étincelles d'une ou deux couleurs. */
  firework(x: number, y: number, z: number, count = 120, speed = 9): void {
    const first = this.rng.int(0, this.palette.length - 1);
    for (let i = 0; i < count; i++) {
      const u = this.rng.range(-1, 1);
      const a = this.rng.range(0, Math.PI * 2);
      const r = Math.sqrt(1 - u * u);
      const v = speed * this.rng.range(0.85, 1);
      const c = (first + (i % 2) * 3) % this.palette.length;
      this.spawn(x, y, z, r * Math.cos(a) * v, u * v, r * Math.sin(a) * v, 1.8, 2.2, c);
    }
  }

  update(dt: number): void {
    if (this.alive === 0) return;
    let alive = 0;
    for (let i = 0; i < this.capacity; i++) {
      const life = (this.life[i] as number) - dt;
      if (life + dt <= 0) continue;
      this.life[i] = life;
      const o = i * 3;
      if (life <= 0) {
        this.position[o + 1] = HIDDEN_Y;
        continue;
      }
      alive++;
      const k = Math.exp(-(this.drag[i] as number) * dt);
      this.velocity[o] = (this.velocity[o] as number) * k;
      this.velocity[o + 1] = (this.velocity[o + 1] as number) * k - GRAVITY * dt;
      this.velocity[o + 2] = (this.velocity[o + 2] as number) * k;
      this.position[o] = (this.position[o] as number) + (this.velocity[o] as number) * dt;
      this.position[o + 1] =
        (this.position[o + 1] as number) + (this.velocity[o + 1] as number) * dt;
      this.position[o + 2] =
        (this.position[o + 2] as number) + (this.velocity[o + 2] as number) * dt;
    }
    this.alive = alive;
    this.points.geometry.getAttribute('position').needsUpdate = true;
  }

  /** Recentrage du monde : les confettis en vol suivent. */
  shift(dx: number, dz: number): void {
    for (let i = 0; i < this.capacity; i++) {
      if ((this.life[i] as number) <= 0) continue;
      this.position[i * 3] = (this.position[i * 3] as number) - dx;
      this.position[i * 3 + 2] = (this.position[i * 3 + 2] as number) - dz;
    }
  }

  dispose(): void {
    this.points.geometry.dispose();
    (this.points.material as PointsMaterial).dispose();
  }

  private spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    drag: number,
    colorIndex = this.rng.int(0, this.palette.length - 1),
  ): void {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.spawned++;
    const o = i * 3;
    if ((this.life[i] as number) <= 0) this.alive++;
    this.position[o] = x;
    this.position[o + 1] = y;
    this.position[o + 2] = z;
    this.velocity[o] = vx;
    this.velocity[o + 1] = vy;
    this.velocity[o + 2] = vz;
    this.life[i] = life * this.rng.range(0.8, 1.2);
    this.drag[i] = drag;
    const color = this.palette[colorIndex] as Color;
    this.colors[o] = color.r;
    this.colors[o + 1] = color.g;
    this.colors[o + 2] = color.b;
    this.points.geometry.getAttribute('color').needsUpdate = true;
  }
}
