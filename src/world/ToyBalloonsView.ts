import {
  Color,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  Quaternion,
  Vector3,
  type Material,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { PALETTE } from '../models/palette';
import { createToyBalloon } from '../models/wagonProps';
import { BALLOON_FLIGHT, balloonFlight } from '../wagons/toys';

/** Ballons en vol au plus : 8 wagons de jouets, 4 ballons chacun. */
const BALLOONS = 32;

interface Flying {
  /** Point de départ (absolu). */
  x: number;
  y: number;
  z: number;
  /** Avant du train et direction du quai (vecteurs unitaires dans le plan). */
  fx: number;
  fz: number;
  sx: number;
  sz: number;
  speed: number;
  phase: number;
  /** Temps depuis le lâcher (s) ; `BALLOON_FLIGHT.life` ou plus : case libre. */
  t: number;
  readonly color: Color;
}

const m = new Matrix4();
const q = new Quaternion();
const pos = new Vector3();
const scale = new Vector3();
const pose = { along: 0, side: 0, up: 0, scale: 0 };

/**
 * Les ballons qui s'envolent du wagon de jouets (addendum 0.3 §9) : un seul maillage instancié
 * (1 draw call, sans ombre), couleurs de la palette. Chacun suit `balloonFlight` depuis son point
 * de départ absolu, écrit à chaque image en coordonnées de rendu.
 */
export class ToyBalloonsView {
  readonly mesh: InstancedMesh;
  private readonly flying: Flying[] = [];
  private nextSlot = 0;

  constructor(
    private readonly origin: FloatingOrigin,
    /** `dressedWood` : la couleur d'instance teint le ballon (blanc), pas la ficelle. */
    material: Material,
  ) {
    this.mesh = new InstancedMesh(createToyBalloon(), material, BALLOONS);
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
    for (let i = 0; i < BALLOONS; i++) {
      const white = new Color(PALETTE.white);
      // La couleur d'instance existe dès le départ : pas de nouveau shader au premier ballon.
      this.mesh.setColorAt(i, white);
      this.flying.push({
        x: 0,
        y: 0,
        z: 0,
        fx: 1,
        fz: 0,
        sx: 0,
        sz: 0,
        speed: 0,
        phase: 0,
        t: BALLOON_FLIGHT.life,
        color: white,
      });
    }
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.name = 'toyBalloons';
  }

  /** Ballons en vol (debug, e2e). */
  get count(): number {
    return this.mesh.count;
  }

  /**
   * Un ballon lâché en (x, y, z) absolus par un wagon de cap `heading`, qui dérive vers le quai
   * (`side` : +1 à gauche de la voie) et part avec la vitesse du train (`speed`, m/s).
   */
  release(
    x: number,
    y: number,
    z: number,
    heading: number,
    side: 1 | -1,
    speed: number,
    tint: keyof typeof PALETTE,
  ): void {
    const i = this.nextSlot;
    this.nextSlot = (i + 1) % BALLOONS;
    const f = this.flying[i] as Flying;
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    f.x = x;
    f.y = y;
    f.z = z;
    // Avant (cos θ, −sin θ), gauche (−sin θ, −cos θ).
    f.fx = c;
    f.fz = -s;
    f.sx = -s * side;
    f.sz = -c * side;
    f.speed = speed;
    f.phase = i * 1.7;
    f.t = 0;
    f.color.set(PALETTE[tint]);
  }

  /** Une image : les ballons montent ; ceux en fin de vie disparaissent. */
  update(dt: number): void {
    let n = 0;
    for (const f of this.flying) {
      if (f.t >= BALLOON_FLIGHT.life) continue;
      f.t += dt;
      balloonFlight(f.t, f.speed, f.phase, pose);
      if (pose.scale <= 0) continue;
      pos.set(
        this.origin.toRenderX(f.x + f.fx * pose.along + f.sx * pose.side),
        f.y + pose.up,
        this.origin.toRenderZ(f.z + f.fz * pose.along + f.sz * pose.side),
      );
      this.mesh.setMatrixAt(n, m.compose(pos, q, scale.setScalar(pose.scale)));
      this.mesh.setColorAt(n++, f.color);
    }
    this.mesh.count = n;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
