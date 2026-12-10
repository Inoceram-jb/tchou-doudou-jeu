import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { EduDirector, MOMENT_GAP, type MomentKind } from '../../../src/edu/EduDirector';
import { Milestones } from '../../../src/edu/Milestones';
import type { BiomeId } from '../../../src/world/biomeIds';

const STEP = 1 / 60;

/** Roule `seconds` à `speed` m/s ; renvoie les moments d'éveil (instant, sorte). */
function drive(seed: number, seconds: number, biome: BiomeId, speed = 13) {
  const director = new EduDirector(createRng(seed));
  const moments: { t: number; kind: MomentKind }[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    const kind = director.update(STEP, { biome, busy: false, moving: speed > 0 });
    if (kind) moments.push({ t, kind });
  }
  return moments;
}

describe('EduDirector : un moment d’éveil toutes les 1 à 2 min (GDD §10.1)', () => {
  it('le premier arrive vite : un ballon-lettre dans la première minute', () => {
    for (let seed = 0; seed < 20; seed++) {
      const [first] = drive(seed, 60, 'countryside');
      expect(first?.kind).toBe('balloon');
      expect(first!.t).toBeLessThan(40);
    }
  });

  it('puis toutes les 1 à 2 minutes, en variant (lettres, couleurs, comptage)', () => {
    const moments = drive(4, 900, 'countryside');
    for (let i = 1; i < moments.length; i++) {
      const gap = moments[i]!.t - moments[i - 1]!.t;
      expect(gap).toBeGreaterThanOrEqual(MOMENT_GAP[0] - 0.1);
      expect(gap).toBeLessThanOrEqual(MOMENT_GAP[1] + 0.1);
    }
    expect(new Set(moments.map((m) => m.kind))).toEqual(new Set(['balloon', 'color', 'count']));
  });

  it('pas de « Combien ? » en ville ni en montagne : les autres moments continuent', () => {
    for (const biome of ['city', 'mountain'] as const) {
      const kinds = drive(2, 900, biome).map((m) => m.kind);
      expect(kinds).not.toContain('count');
      expect(kinds).toContain('color');
      expect(kinds).toContain('balloon');
    }
  });

  it('à l’arrêt, le temps ne compte pas ; occupé (gare, vache…), le moment attend', () => {
    const director = new EduDirector(createRng(1));
    for (let t = 0; t < 300; t += STEP) {
      expect(director.update(STEP, { biome: 'forest', busy: false, moving: false })).toBeNull();
    }
    let kind: MomentKind | null = null;
    for (let t = 0; t < 60 && !kind; t += STEP) {
      kind = director.update(STEP, { biome: 'forest', busy: true, moving: true });
    }
    expect(kind).toBeNull();
    kind = director.update(STEP, { biome: 'forest', busy: false, moving: true });
    expect(kind).toBe('balloon');
  });

  it('un moment qui n’a pas sa place maintenant est repris peu après', () => {
    const director = new EduDirector(createRng(1));
    let kind: MomentKind | null = null;
    let t = 0;
    for (; t < 60 && !kind; t += STEP) {
      kind = director.update(STEP, { biome: 'forest', busy: false, moving: true });
    }
    director.cancel();
    let again: MomentKind | null = null;
    for (let u = 0; u < 10 && !again; u += STEP) {
      again = director.update(STEP, { biome: 'forest', busy: false, moving: true });
    }
    expect(again).toBe(kind);
  });
});

describe('Critère M5 : en maintenant A 5 min, des lettres, des chiffres et des couleurs', () => {
  it('ballon-lettre, défi des couleurs et bornes dans les 5 premières minutes', () => {
    for (const biome of ['countryside', 'forest', 'mountain', 'city'] as const) {
      for (let seed = 0; seed < 10; seed++) {
        const moments = drive(seed, 300, biome);
        expect(moments.some((m) => m.kind === 'balloon')).toBe(true);
        expect(moments.some((m) => m.kind === 'color')).toBe(true);
        // Bornes au fil de la voie : 13 m/s pendant 5 min, depuis l'abscisse de départ.
        const milestones = new Milestones(200);
        for (let s = 0; s < 4200; s += 16) milestones.addSegment({ length: 16 }, s);
        const numbers = milestones.passed(130 + 13 * 300);
        expect(numbers.length).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

describe('Moment lancé par le copilote (GDD §11)', () => {
  it('le directeur attend au moins … s avant le sien (pas deux moments d’affilée)', () => {
    const director = new EduDirector(createRng(2));
    const ctx = { biome: 'countryside' as BiomeId, busy: false, moving: true };
    // Juste avant le premier moment prévu (20 à 35 s), le copilote en lance un.
    for (let t = 0; t < 19; t += STEP) expect(director.update(STEP, ctx)).toBeNull();
    director.postpone(30);
    let next = -1;
    for (let t = 0; t < 60 && next < 0; t += STEP) if (director.update(STEP, ctx)) next = t;
    expect(next).toBeGreaterThanOrEqual(29.9);
    expect(next).toBeLessThan(31);
  });

  it('un report plus court que l’attente prévue ne l’avance pas', () => {
    const a = new EduDirector(createRng(3));
    const b = new EduDirector(createRng(3));
    b.postpone(1);
    const ctx = { biome: 'countryside' as BiomeId, busy: false, moving: true };
    for (let t = 0; t < 60; t += STEP) expect(b.update(STEP, ctx)).toBe(a.update(STEP, ctx));
  });
});
