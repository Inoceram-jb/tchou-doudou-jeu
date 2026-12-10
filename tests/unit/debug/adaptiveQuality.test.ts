import { describe, expect, it } from 'vitest';
import {
  AdaptiveQuality,
  QUALITY_LEVELS,
  SUSTAIN_SECONDS,
  targetFps,
  WARMUP_SECONDS,
} from '../../../src/debug/AdaptiveQuality';
import { decorKept, FILLER_DECOR } from '../../../src/world/decorThinning';

/** Fait tourner `seconds` à `fps` images/s ; renvoie le nombre de changements de niveau. */
function run(q: AdaptiveQuality, seconds: number, fps: number): number {
  let changes = 0;
  const dt = 1 / fps;
  for (let t = 0; t < seconds; t += dt) if (q.frame(dt)) changes++;
  return changes;
}

describe('Qualité adaptative au doigt (addendum 0.8) : cible à 40 i/s', () => {
  it('écran à 90 Hz : 45 i/s, le monde garde sa beauté au doigt', () => {
    const q = new AdaptiveQuality(null, () => targetFps('touch'));
    expect(run(q, 120, 45)).toBe(0);
    expect(q.level).toBe(0);
  });

  it('sous 40 i/s pendant 5 s, on allège quand même', () => {
    const q = new AdaptiveQuality(null, () => targetFps('touch'));
    run(q, WARMUP_SECONDS + SUSTAIN_SECONDS + 1.5, 35);
    expect(q.level).toBe(1);
  });

  it('à la manette ou au clavier, la cible reste 50 ; elle suit le mode du moment', () => {
    let mode: 'touch' | 'classic' = 'touch';
    const q = new AdaptiveQuality(null, () => targetFps(mode));
    run(q, 30, 45);
    expect(q.level).toBe(0);
    mode = 'classic';
    run(q, SUSTAIN_SECONDS + 1.5, 45);
    expect(q.level).toBe(1);
  });
});

describe('Qualité adaptative (plan M4.6) : sous 50 fps pendant 5 s, on allège', () => {
  it('à 60 fps, rien ne change', () => {
    const q = new AdaptiveQuality();
    expect(run(q, 120, 60)).toBe(0);
    expect(q.level).toBe(0);
  });

  it('sous 50 fps pendant 5 s (après la mise en route) : un cran de moins', () => {
    const q = new AdaptiveQuality();
    run(q, WARMUP_SECONDS + SUSTAIN_SECONDS - 1, 40);
    expect(q.level).toBe(0);
    run(q, 2.5, 40);
    expect(q.level).toBe(1);
  });

  it('dans l’ordre : densité du décor, puis ombres, puis pixelRatio ; jamais au-delà du dernier', () => {
    const q = new AdaptiveQuality();
    const seen = [q.settings];
    for (let i = 0; i < QUALITY_LEVELS.length + 2; i++) {
      run(q, WARMUP_SECONDS + SUSTAIN_SECONDS + 1.5, 20);
      seen.push(q.settings);
    }
    expect(q.level).toBe(QUALITY_LEVELS.length - 1);
    const first = QUALITY_LEVELS[0]!;
    expect(first.decor).toBe(1);
    expect(first.shadows).toBe(true);
    // Décor allégé avant les ombres, ombres avant la résolution.
    expect(QUALITY_LEVELS[1]!.decor).toBeLessThan(1);
    expect(QUALITY_LEVELS[1]!.shadows).toBe(true);
    expect(QUALITY_LEVELS[1]!.pixelRatio).toBe(first.pixelRatio);
    expect(QUALITY_LEVELS[2]!.shadows).toBe(false);
    expect(QUALITY_LEVELS[2]!.pixelRatio).toBe(first.pixelRatio);
    for (let i = 1; i < seen.length; i++) {
      expect(seen[i]!.decor).toBeLessThanOrEqual(seen[i - 1]!.decor);
      expect(seen[i]!.pixelRatio).toBeLessThanOrEqual(seen[i - 1]!.pixelRatio);
      if (!seen[i - 1]!.shadows) expect(seen[i]!.shadows).toBe(false);
    }
  });

  it('un à-coup passager ne suffit pas', () => {
    const q = new AdaptiveQuality();
    run(q, WARMUP_SECONDS + 1, 60);
    for (let i = 0; i < 10; i++) {
      run(q, 2, 30);
      run(q, 1, 60);
    }
    expect(q.level).toBe(0);
  });

  it('onglet caché (très longue image) : ignoré', () => {
    const q = new AdaptiveQuality();
    run(q, WARMUP_SECONDS + 1, 60);
    for (let i = 0; i < 10; i++) q.frame(2);
    run(q, 2, 60);
    expect(q.level).toBe(0);
  });

  it('remise en route (retour du dépôt) : la mesure repart de zéro', () => {
    const q = new AdaptiveQuality();
    run(q, WARMUP_SECONDS + SUSTAIN_SECONDS - 1, 40);
    q.restart();
    run(q, WARMUP_SECONDS - 0.5, 40);
    expect(q.level).toBe(0);
  });

  it('niveau imposé (?quality=) : figé', () => {
    const q = new AdaptiveQuality(2);
    expect(q.level).toBe(2);
    expect(run(q, 60, 10)).toBe(0);
    expect(q.level).toBe(2);
  });
});

describe('Décor allégé : les mêmes objets disparaissent toujours, et seulement eux', () => {
  it('proportion conservée ≈ densité, ensembles emboîtés', () => {
    let kept60 = 0;
    let kept100 = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) {
      const x = i * 7.31;
      const z = (i % 97) * 13.7 - 600;
      const at60 = decorKept(x, z, 0.6);
      const at40 = decorKept(x, z, 0.4);
      if (at60) kept60++;
      if (decorKept(x, z, 1)) kept100++;
      if (at40) expect(at60).toBe(true);
    }
    expect(kept100).toBe(n);
    expect(kept60 / n).toBeGreaterThan(0.55);
    expect(kept60 / n).toBeLessThan(0.65);
  });

  it('seul le décor de remplissage s’allège (jamais maisons, moulins, lampadaires)', () => {
    expect(FILLER_DECOR.has('bush')).toBe(true);
    expect(FILLER_DECOR.has('roundTree')).toBe(true);
    for (const kind of [
      'farmhouse',
      'barn',
      'windmill',
      'building',
      'lamppost',
      'fence',
    ] as const) {
      expect(FILLER_DECOR.has(kind)).toBe(false);
    }
  });
});
