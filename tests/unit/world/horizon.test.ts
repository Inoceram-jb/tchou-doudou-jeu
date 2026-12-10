import type { Mesh } from 'three';
import { describe, expect, it } from 'vitest';
import { CAMERA_FAR, CAMERA_NEAR } from '../../../src/world/cameraPlanes';
import { Horizon, HORIZON_RADII } from '../../../src/world/Horizon';

/**
 * Plus petit écart de profondeur que le tampon 24 bits distingue à la distance `d` (m), pour une
 * caméra en perspective : d² / (near × 2²⁴), à peu près.
 */
const depthStep = (d: number): number => (d * d) / (CAMERA_NEAR * 2 ** 24);

describe('Horizon : pas de scintillement des silhouettes lointaines (addendum 0.1.1, B6)', () => {
  it('collines et pics ne sont jamais coplanaires : couches franchement séparées en profondeur', () => {
    const { hills, peaks } = HORIZON_RADII;
    expect(peaks - hills).toBeGreaterThanOrEqual(10);
    // Cent fois la précision du tampon de profondeur à cette distance, au moins.
    expect(peaks - hills).toBeGreaterThan(100 * depthStep(peaks));
  });

  it('les sommets de chaque couche sont bien à son rayon', () => {
    const horizon = new Horizon();
    const radii = horizon.group.children.map((child) => {
      const p = (child as Mesh).geometry.getAttribute('position');
      const r = Math.hypot(p.getX(0), p.getZ(0));
      for (let i = 0; i < p.count; i++) expect(Math.hypot(p.getX(i), p.getZ(i))).toBeCloseTo(r, 3);
      return r;
    });
    expect(radii.sort()).toEqual([HORIZON_RADII.hills, HORIZON_RADII.peaks].sort());
    horizon.dispose();
  });

  it('les silhouettes ne projettent ni ne reçoivent d’ombres, et tiennent avant le plan lointain', () => {
    const horizon = new Horizon();
    for (const child of horizon.group.children) {
      expect(child.castShadow).toBe(false);
      expect(child.receiveShadow).toBe(false);
    }
    expect(Math.max(HORIZON_RADII.hills, HORIZON_RADII.peaks)).toBeLessThan(CAMERA_FAR);
    horizon.dispose();
  });
});
