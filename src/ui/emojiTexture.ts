import { CanvasTexture, SRGBColorSpace, type Texture } from 'three';

const cache = new Map<string, Texture>();

/** Textures en cache (emojis, lettres) : elles s'ajoutent à leur premier usage, bornées. */
export const cachedTextureCount = (): number => cache.size;

/** Texture d'un emoji dessiné en canvas (panneaux-icônes), mise en cache par emoji. */
export function emojiTexture(emoji: string, size = 128): Texture {
  const cached = cache.get(emoji);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${Math.round(size * 0.78)}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    ctx.fillText(emoji, size / 2, size / 2 + size * 0.04);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  cache.set(emoji, texture);
  return texture;
}

/**
 * Texture d'une grosse lettre (wagon-lettres), police ronde du HUD, mise en cache par lettre.
 * Fond transparent : la lettre se pose sur le panneau blanc du wagon.
 */
export function letterTexture(letter: string, color: string, size = 128): Texture {
  const key = `letter:${letter}:${color}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const texture = createLetterTexture(letter, color, size);
  cache.set(key, texture);
  return texture;
}

/** Même dessin, hors cache : l'appelant libère la texture (banderole d'un avion). */
export function createLetterTexture(letter: string, color: string, size = 128): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.font = `700 ${Math.round(size * 0.8)}px Fredoka, "Baloo 2", system-ui, sans-serif`;
    ctx.fillText(letter, size / 2, size / 2 + size * 0.05);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/**
 * Pastille ronde blanche avec un chiffre ou une lettre de couleur, mise en cache : chiffres
 * géants des bornes et des passagers, lettre des ballons. Lisible sur n'importe quel fond.
 */
export function badgeTexture(text: string, color: string, size = 256): Texture {
  const key = `badge:${text}:${color}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const r = size / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(r, r, r * 0.94, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = size * 0.06;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    const scale = text.length > 1 ? 0.56 : 0.7;
    ctx.font = `700 ${Math.round(size * scale)}px Fredoka, "Baloo 2", system-ui, sans-serif`;
    ctx.fillText(text, r, r + size * 0.05);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  cache.set(key, texture);
  return texture;
}

/**
 * Prénom en grandes capitales, ajusté à la largeur (fronton de la Gare de {prénom}). Hors
 * cache : l'appelant libère la texture.
 */
export function createNameTexture(
  name: string,
  color: string,
  width = 1024,
  height = 300,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(4, 4, width - 8, height - 8, height * 0.3);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    let size = height * 0.72;
    const text = name.toUpperCase();
    do {
      ctx.font = `700 ${Math.round(size)}px Fredoka, "Baloo 2", system-ui, sans-serif`;
      size *= 0.92;
    } while (ctx.measureText(text).width > width * 0.9 && size > 20);
    ctx.fillText(text, width / 2, height / 2 + height * 0.05);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function disposeEmojiTextures(): void {
  for (const texture of cache.values()) texture.dispose();
  cache.clear();
}
