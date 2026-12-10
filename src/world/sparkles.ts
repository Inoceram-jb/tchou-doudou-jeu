import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Rng } from '../core/Rng';
import { SmokeParticles } from './SmokeParticles';

/** Étincelle à quatre branches au halo doux (blanche : la teinte vient des particules). */
function sparkleTexture(): CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const c = size / 2;
    const glow = ctx.createRadialGradient(c, c, 0, c, c, c);
    glow.addColorStop(0, 'rgba(255,255,255,0.9)');
    glow.addColorStop(0.25, 'rgba(255,255,255,0.35)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? c * 0.95 : c * 0.16;
      const a = (i * Math.PI) / 4;
      ctx.lineTo(c + r * Math.cos(a), c + r * Math.sin(a));
    }
    ctx.closePath();
    ctx.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Traînée d'étoiles scintillantes de la loco Étoile (GDD §8.1) : dorées, additives. */
export function createSparkles(rng: Rng): SmokeParticles {
  const sparkles = new SmokeParticles(rng, {
    tint: '#FFE27A',
    additive: true,
    grow: -0.7,
    name: 'sparkles',
  });
  sparkles.setMap(sparkleTexture());
  return sparkles;
}
