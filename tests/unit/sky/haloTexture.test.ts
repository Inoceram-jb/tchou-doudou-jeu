import { describe, expect, it } from 'vitest';
import { haloPixels } from '../../../src/sky/HaloView';

/**
 * Taches du halo sur l'iPad (recette 0.8.1) : le dégradé dessiné dans un canvas 2D était tramé
 * par Safari, et l'envoi à WebGL (alpha non prémultiplié) changeait ce bruit en pixels colorés
 * là où le halo est presque transparent. Les texels sont désormais calculés : blancs partout.
 */
describe('Texture du halo (dégradé radial calculé)', () => {
  const size = 64;
  const px = haloPixels(size);
  const alphaAt = (x: number, y: number): number => px[(y * size + x) * 4 + 3] as number;

  it('est blanche partout : seule l’opacité varie (aucun pixel coloré)', () => {
    expect(px.length).toBe(size * size * 4);
    for (let i = 0; i < px.length; i += 4) {
      expect([px[i], px[i + 1], px[i + 2]]).toEqual([255, 255, 255]);
    }
  });

  it('est opaque au centre, à 55 % au quart du rayon, transparente au bord et aux coins', () => {
    expect(alphaAt(32, 32)).toBeGreaterThan(240);
    expect(alphaAt(32 + 8, 32)).toBeGreaterThan(130);
    expect(alphaAt(32 + 8, 32)).toBeLessThan(150);
    expect(alphaAt(63, 32)).toBeLessThan(8);
    expect(alphaAt(0, 0)).toBe(0);
  });

  it('s’éteint du centre vers le bord, sans remonter', () => {
    for (let x = 33; x < size; x++) expect(alphaAt(x, 32)).toBeLessThanOrEqual(alphaAt(x - 1, 32));
  });
});
