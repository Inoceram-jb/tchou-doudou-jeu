import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { DayNightCycle, type SkyState } from '../../../src/sky/DayNightCycle';
import { applyOvercast, OVERCAST } from '../../../src/sky/overcast';
import { BIOMES } from '../../../src/world/biomeIds';
import { BIOME_DEFS } from '../../../src/world/biomes';

/** Luminance perçue (sRGB) d'une couleur Three (stockée en linéaire). */
function luma(c: Color): number {
  const s = c.clone().convertLinearToSRGB();
  return 0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b;
}

/** Saturation (0 = gris) d'une couleur, en sRGB. */
function saturation(c: Color): number {
  const s = c.clone().convertLinearToSRGB();
  const max = Math.max(s.r, s.g, s.b);
  return max === 0 ? 0 : (max - Math.min(s.r, s.g, s.b)) / max;
}

function noon(biomeSky: string): SkyState {
  const cycle = new DayNightCycle();
  cycle.setTime(180);
  return cycle.sky(new Color(biomeSky));
}

describe('Ciel couvert léger (addendum 0.3 §4)', () => {
  it('temps clair : rien ne change', () => {
    const sky = noon(BIOME_DEFS.countryside.sky);
    const before = { sky: sky.sky.clone(), sun: sky.sunIntensity, hemi: sky.hemiIntensity };
    const fog = new Color(BIOME_DEFS.countryside.fog);
    const fogBefore = fog.clone();
    applyOvercast(sky, fog, 0);
    expect(sky.sky.equals(before.sky)).toBe(true);
    expect(fog.equals(fogBefore)).toBe(true);
    expect(sky.sunIntensity).toBe(before.sun);
    expect(sky.hemiIntensity).toBe(before.hemi);
  });

  it('couvert : le ciel et le brouillard tirent vers un gris-bleu doux, dans chaque biome', () => {
    for (const id of BIOMES) {
      const clear = noon(BIOME_DEFS[id].sky).sky.clone();
      const sky = noon(BIOME_DEFS[id].sky);
      const fog = new Color(BIOME_DEFS[id].fog);
      const clearFog = fog.clone();
      applyOvercast(sky, fog, 1);
      expect(saturation(sky.sky)).toBeLessThan(saturation(clear));
      expect(luma(sky.sky)).toBeLessThan(luma(clear));
      // Doux : jamais un ciel d'orage.
      expect(luma(sky.sky)).toBeGreaterThan(0.6);
      expect(luma(fog)).toBeGreaterThan(0.6);
      expect(fog.equals(clearFog)).toBe(false);
      // Gris-bleu : le bleu domine encore.
      expect(sky.sky.b).toBeGreaterThan(sky.sky.r);
    }
  });

  it('le soleil faiblit un peu, la lumière d’ambiance reste : les couleurs restent franches', () => {
    const clear = noon(BIOME_DEFS.city.sky);
    const sun = clear.sunIntensity;
    const hemi = clear.hemiIntensity;
    applyOvercast(clear, new Color(), 1);
    expect(clear.sunIntensity).toBeLessThan(sun);
    expect(clear.sunIntensity).toBeGreaterThanOrEqual(sun * 0.65);
    expect(clear.hemiIntensity).toBe(hemi);
    expect(OVERCAST.sunDim).toBeLessThanOrEqual(0.35);
  });

  it('à moitié couvert : entre les deux', () => {
    const half = noon(BIOME_DEFS.forest.sky);
    const full = noon(BIOME_DEFS.forest.sky);
    const clear = noon(BIOME_DEFS.forest.sky).sky.clone();
    applyOvercast(half, new Color(), 0.5);
    applyOvercast(full, new Color(), 1);
    expect(luma(half.sky)).toBeLessThan(luma(clear));
    expect(luma(half.sky)).toBeGreaterThan(luma(full.sky));
  });
});
