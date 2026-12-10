import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  type Texture,
} from 'three';

const CAPACITY = 512;

/**
 * Halos doux autour des lumières la nuit (GDD §6.4 : lampadaires) : une seule série de
 * points additifs, positions réécrites quand la liste des lumières change.
 */
export class HaloView {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly positions = new Float32Array(CAPACITY * 3);
  private readonly texture: Texture;

  constructor(size = 4.5) {
    this.texture = createHaloTexture();
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    geometry.setDrawRange(0, 0);
    this.points = new Points(
      geometry,
      new PointsMaterial({
        map: this.texture,
        color: '#FFD98A',
        size,
        sizeAttenuation: true,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        opacity: 0,
      }),
    );
    this.points.frustumCulled = false;
    this.points.name = 'halos';
  }

  /** Remplace la liste des lumières (coordonnées de rendu, x, y, z à la suite). */
  setPositions(xyz: readonly number[]): void {
    const n = Math.min(CAPACITY, Math.floor(xyz.length / 3));
    for (let i = 0; i < n * 3; i++) this.positions[i] = xyz[i] as number;
    const geometry = this.points.geometry;
    geometry.setDrawRange(0, n);
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }

  /** 0 le jour, 1 la nuit. */
  setStrength(strength: number): void {
    this.points.material.opacity = strength * 0.85;
    this.points.visible = strength > 0.01;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.texture.dispose();
  }
}

/** Opacité du halo à la distance `t` du centre (0 au centre, 1 au bord) : 1, puis 0,55 au quart, puis 0. */
const haloAlpha = (t: number): number =>
  t < 0.25 ? 1 - 1.8 * t : t < 1 ? 0.55 * ((1 - t) / 0.75) : 0;

/**
 * Texels RGBA du halo, blancs, seule l'opacité varie. Calculés, et non dessinés dans un canvas :
 * Safari y tramait le dégradé, et l'envoi à WebGL changeait ce bruit en pixels colorés là où le
 * halo est presque transparent (taches sur l'iPad, recette 0.8.1).
 */
export function haloPixels(size: number): Uint8Array {
  const px = new Uint8Array(size * size * 4).fill(255);
  const r = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = Math.hypot(x + 0.5 - r, y + 0.5 - r) / r;
      px[(y * size + x) * 4 + 3] = Math.round(255 * haloAlpha(t));
    }
  }
  return px;
}

/** Disque lumineux très doux (dégradé radial). */
export function createHaloTexture(size = 64): Texture {
  const texture = new DataTexture(haloPixels(size), size, size);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
