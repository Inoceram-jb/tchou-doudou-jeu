import { NeutralToneMapping, PCFShadowMap, WebGLRenderer } from 'three';

/** GDD §16 : pixelRatio plafonné à min(devicePixelRatio, 1.5). */
export const MAX_PIXEL_RATIO = 1.5;

/** `antialias` : faux seulement avec `?off=aa` (taches du halo sur l'iPad, addendum 0.8.1 A5). */
export function createRenderer(canvas: HTMLCanvasElement, antialias = true): WebGLRenderer {
  const renderer = new WebGLRenderer({
    canvas,
    antialias,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  // Neutral garde les couleurs franches de la palette jouet (ACES/AgX les désaturent).
  renderer.toneMapping = NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  return renderer;
}
