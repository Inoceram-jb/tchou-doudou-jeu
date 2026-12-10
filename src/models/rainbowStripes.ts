import {
  CanvasTexture,
  MeshLambertMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Material,
} from 'three';
import { BASE_COLORS, PALETTE } from './palette';

/** Défilement des rayures (répétitions de la texture par seconde). */
const SCROLL_SPEED = 0.18;
/** Rayures visibles sur la longueur d'un panneau. */
const REPEAT = 2;

let texture: CanvasTexture | null = null;
let material: MeshLambertMaterial | null = null;

/**
 * Rayures arc-en-ciel animées du wagon surprise (GDD §8.2) : une texture partagée (six
 * couleurs de base en diagonale), qui défile pour tous les wagons arc-en-ciel à la fois.
 */
export function rainbowStripeMaterial(): Material {
  if (material) return material;
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const band = size / BASE_COLORS.length;
    // Bandes diagonales : chaque couleur est un parallélogramme qui se répète sans couture.
    for (let k = -BASE_COLORS.length; k < 2 * BASE_COLORS.length; k++) {
      const color =
        BASE_COLORS[((k % BASE_COLORS.length) + BASE_COLORS.length) % BASE_COLORS.length];
      ctx.fillStyle = PALETTE[color ?? 'tomato'];
      const x = k * band;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + band, 0);
      ctx.lineTo(x + band - size, size);
      ctx.lineTo(x - size, size);
      ctx.closePath();
      ctx.fill();
    }
  }
  texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(REPEAT, 1);
  material = new MeshLambertMaterial({ map: texture });
  return material;
}

/** À chaque image : les rayures défilent. */
export function tickRainbowStripes(dt: number): void {
  if (texture) texture.offset.x = (texture.offset.x - dt * SCROLL_SPEED) % 1;
}

export function disposeRainbowStripes(): void {
  texture?.dispose();
  material?.dispose();
  texture = null;
  material = null;
}
