import {
  CanvasTexture,
  Color,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type Texture,
} from 'three';
import { createRng } from '../core/Rng';

/**
 * Texture de grain de bois générée en canvas, en niveaux de gris clairs : elle module
 * les couleurs par sommet sans les salir. Seed fixe : identique à chaque session.
 */
function createWoodGrainTexture(size = 256): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D indisponible');
  const rng = createRng(0x5eed);
  ctx.fillStyle = 'rgb(250,248,245)';
  ctx.fillRect(0, 0, size, size);
  // Veines parallèles à l'axe U (le fil du bois), légèrement ondulées.
  for (let i = 0; i < 46; i++) {
    const y0 = rng.range(0, size);
    const amp = rng.range(1, 5);
    const freq = rng.range(1, 3);
    const shade = Math.round(rng.range(214, 238));
    ctx.strokeStyle = `rgba(${shade},${shade - 6},${shade - 14},${rng.range(0.25, 0.6).toFixed(2)})`;
    ctx.lineWidth = rng.range(0.6, 2.4);
    ctx.beginPath();
    for (let x = 0; x <= size; x += 8) {
      const y = y0 + Math.sin((x / size) * Math.PI * 2 * freq + i) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export interface ToyMaterials {
  readonly woodGrain: Texture;
  /** Tout le monde jouet (lueur de nuit des fenêtres). */
  readonly paintedWood: MeshStandardMaterial;
  /** Personnages dont la couleur d'instance est le vêtement (`dressOnly`). */
  readonly dressedWood: MeshStandardMaterial;
}

let shared: ToyMaterials | null = null;

/**
 * Lueur de nuit (GDD §6.4 : fenêtres jaunes, lampadaires) : les sommets marqués `glow` par
 * `PartsBuilder` émettent une lumière chaude, d'autant plus forte qu'il fait nuit. Un seul
 * uniform pour tout le monde jouet (aucun draw call en plus).
 */
const nightGlow = { value: 0 };
const GLOW_COLOR = { value: new Color('#FFC867').multiplyScalar(1.6) };

/** 0 le jour, 1 la nuit (fenêtres et ampoules allumées). */
export function setNightGlow(value: number): void {
  nightGlow.value = value;
}

/** Rend un matériau sensible à la lueur de nuit des sommets `glow` (`PartsBuilder`). */
export function addNightGlow(material: MeshStandardMaterial): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNightGlow = nightGlow;
    shader.uniforms.uGlowColor = GLOW_COLOR;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float glow;\nvarying float vGlow;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying float vGlow;\nuniform float uNightGlow;\nuniform vec3 uGlowColor;',
      )
      .replace(
        '#include <emissivemap_fragment>',
        [
          '#include <emissivemap_fragment>',
          // `glow` 1 : lueur chaude commune ; `GLOW_OWN` (2) : la couleur de la pièce.
          'vec3 glowTint = vGlow > 1.5 ? vColor.rgb * 1.6 : uGlowColor;',
          'totalEmissiveRadiance += glowTint * min(vGlow, 1.0) * uNightGlow;',
        ].join('\n'),
      );
  };
  material.customProgramCacheKey = () => 'toy-night-glow';
}

/**
 * Personnages habillés : la couleur d'instance (le vêtement) ne teint que les sommets blancs du
 * modèle, comme `dress()` du studio des autocollants ; visage, cheveux et jambes gardent la leur.
 */
export function dressOnly(shader: { vertexShader: string }): void {
  shader.vertexShader = shader.vertexShader.replace(
    '#include <color_vertex>',
    [
      '#include <color_vertex>',
      '#if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )',
      'if (color.r + color.g + color.b < 2.99) vColor.rgb = color;',
      '#endif',
    ].join('\n'),
  );
}

/** Matériaux partagés par tout le monde jouet (peu de programmes shader, peu de draw calls). */
export function toyMaterials(): ToyMaterials {
  if (!shared) {
    const woodGrain = createWoodGrainTexture();
    const wood = { vertexColors: true, map: woodGrain, roughness: 0.6, metalness: 0 };
    const paintedWood = new MeshStandardMaterial(wood);
    addNightGlow(paintedWood);
    const dressedWood = new MeshStandardMaterial(wood);
    dressedWood.onBeforeCompile = dressOnly;
    dressedWood.customProgramCacheKey = () => 'toy-dressed';
    shared = { woodGrain, paintedWood, dressedWood };
  }
  return shared;
}

export function disposeToyMaterials(): void {
  if (!shared) return;
  shared.woodGrain.dispose();
  shared.paintedWood.dispose();
  shared.dressedWood.dispose();
  shared = null;
}
