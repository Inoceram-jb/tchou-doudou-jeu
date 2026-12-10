import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshBasicMaterial,
} from 'three';
import type { FloatingOrigin } from '../core/FloatingOrigin';
import { PALETTE } from '../models/palette';
import { RAINBOW, rainbowOpacity, type rainbowArch } from './rainbow';

/** Les six couleurs de base, de l'extérieur (rouge) vers l'intérieur (violet). */
const BANDS = [
  PALETTE.tomato,
  PALETTE.orange,
  PALETTE.sun,
  PALETTE.apple,
  PALETTE.sky,
  PALETTE.violet,
];
/** Épaisseur d'une bande, en part du rayon. */
const BAND = 0.05;
const SEGMENTS = 64;

/** Demi-anneau de rayon 1 dans le plan XY (bandes nettes : sommets propres à chaque bande). */
function createRainbowGeometry(): BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new Color();
  BANDS.forEach((hex, band) => {
    c.set(hex);
    const outer = 1 - band * BAND;
    const inner = outer - BAND;
    const base = positions.length / 3;
    for (let i = 0; i <= SEGMENTS; i++) {
      const a = (Math.PI * i) / SEGMENTS;
      const cos = Math.cos(a);
      const sin = Math.sin(a);
      positions.push(cos * outer, sin * outer, 0, cos * inner, sin * inner, 0);
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      if (i < SEGMENTS) {
        const k = base + i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(positions, 3));
  g.setAttribute('color', new Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  return g;
}

/**
 * Arc-en-ciel du copilote (GDD §11) : une arche posée par-dessus la voie (`rainbowArch`), un
 * seul draw call, le temps de sa vie. Pas de brouillard : elle reste vive de loin.
 */
export class RainbowView {
  readonly mesh: Mesh<BufferGeometry, MeshBasicMaterial>;
  private t = -1;
  /** Centre de l'arche, coordonnées absolues (le rendu soustrait l'origine). */
  private x = 0;
  private z = 0;

  constructor() {
    this.mesh = new Mesh(
      createRainbowGeometry(),
      new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: DoubleSide,
        fog: false,
      }),
    );
    this.mesh.name = 'rainbow';
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  get active(): boolean {
    return this.t >= 0;
  }

  /** Pose l'arche ; faux s'il y en a déjà une. */
  start(arch: ReturnType<typeof rainbowArch>): boolean {
    if (this.active) return false;
    this.t = 0;
    this.x = arch.x;
    this.z = arch.z;
    this.mesh.position.y = arch.y;
    this.mesh.scale.setScalar(arch.radius);
    this.mesh.rotation.set(0, arch.rotationY, 0);
    return true;
  }

  update(dt: number, origin: FloatingOrigin): void {
    if (!this.active) return;
    this.t += dt;
    if (this.t >= RAINBOW.life) {
      this.t = -1;
      this.mesh.visible = false;
      return;
    }
    this.mesh.position.x = origin.toRenderX(this.x);
    this.mesh.position.z = origin.toRenderZ(this.z);
    this.mesh.material.opacity = rainbowOpacity(this.t);
    this.mesh.visible = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
