import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  type Material,
} from 'three';
import { createRng } from '../core/Rng';

/**
 * Rayon de chaque couche (m). Jamais le même : deux couches coplanaires scintillent en fines
 * rayures (z-fighting, addendum 0.1.1, B6). Les collines passent franchement devant les pics.
 */
export const HORIZON_RADII = { hills: 285, peaks: 300 } as const;
const SEGMENTS = 96;

/**
 * Anneau de silhouettes lointaines (GDD §5.1) : la scène se termine par des collines, ou des
 * pics enneigés en montagne, noyés dans le brouillard. Il suit la caméra (pas de parallaxe à
 * cette distance) ; sa couleur et la hauteur des pics suivent le biome.
 */
export class Horizon {
  readonly group = new Group();
  private readonly hillMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  private readonly peakMaterial = new MeshBasicMaterial({ vertexColors: true, side: DoubleSide });
  private readonly hills: Mesh;
  private readonly peaks: Mesh;

  constructor() {
    this.hills = new Mesh(ringGeometry(11, HORIZON_RADII.hills, 0.35, false), this.hillMaterial);
    this.peaks = new Mesh(ringGeometry(29, HORIZON_RADII.peaks, 1, true), this.peakMaterial);
    this.peaks.scale.y = 0.01;
    this.group.add(this.hills, this.peaks);
    this.group.name = 'horizon';
  }

  /** `peaks` ∈ [0, 1] : présence de la montagne ; `color` : teinte des collines. */
  update(x: number, z: number, hillColor: Color, hillHeight: number, peaks: number): void {
    this.group.position.set(x, -1, z);
    this.hillMaterial.color.copy(hillColor);
    this.hills.scale.y = hillHeight;
    this.peaks.scale.y = Math.max(0.01, peaks * 75);
    this.peaks.visible = peaks > 0.02;
  }

  dispose(): void {
    for (const m of [this.hills, this.peaks]) m.geometry.dispose();
    for (const m of [this.hillMaterial, this.peakMaterial] as Material[]) m.dispose();
  }
}

/**
 * Bande de relief à `radius` m autour de la caméra, hauteur normalisée (multipliée par
 * `scale.y`). `snowCaps` : sommets blancs (pics de montagne).
 */
function ringGeometry(
  seed: number,
  radius: number,
  sharpness: number,
  snowCaps: boolean,
): BufferGeometry {
  const rng = createRng(seed);
  const heights = Array.from({ length: SEGMENTS }, () => rng.range(0.3, 1) ** (1 / sharpness));
  const positions: number[] = [];
  const colors: number[] = [];
  const base = new Color(snowCaps ? '#A9B5C9' : '#FFFFFF');
  const snow = new Color('#F6F9FC');
  for (let i = 0; i < SEGMENTS; i++) {
    const a0 = (i / SEGMENTS) * Math.PI * 2;
    const a1 = ((i + 1) / SEGMENTS) * Math.PI * 2;
    const h0 = heights[i] as number;
    const h1 = heights[(i + 1) % SEGMENTS] as number;
    const x0 = Math.cos(a0) * radius;
    const z0 = Math.sin(a0) * radius;
    const x1 = Math.cos(a1) * radius;
    const z1 = Math.sin(a1) * radius;
    // Deux triangles par tranche, visibles depuis l'intérieur de l'anneau.
    const quad = [
      [x0, 0, z0, false],
      [x0, h0, z0, true],
      [x1, 0, z1, false],
      [x1, 0, z1, false],
      [x0, h0, z0, true],
      [x1, h1, z1, true],
    ] as const;
    for (const [x, y, z, top] of quad) {
      positions.push(x, y, z);
      const c = snowCaps && top && y > 0.75 ? snow : base;
      colors.push(c.r, c.g, c.b);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  g.computeBoundingSphere();
  return g;
}
