import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import {
  BLEND_DELAY,
  BLEND_LENGTH,
  biomeWeightsAt,
  newBiomeWeights,
} from '../../../src/world/biomeBlend';
import { BIOME_DEFS } from '../../../src/world/biomes';
import { BIOMES } from '../../../src/world/biomeIds';

describe('Définitions de biomes (GDD §5.6, déclaratives)', () => {
  it('chaque biome a une définition complète', () => {
    for (const id of BIOMES) {
      const def = BIOME_DEFS[id];
      expect(def.id).toBe(id);
      for (const color of [def.sky, def.fog, def.ground.low, def.ground.high]) {
        expect(() => new Color(color)).not.toThrow();
      }
      expect(def.terrain.amplitude).toBeGreaterThanOrEqual(0);
      expect(def.decor.length).toBeGreaterThan(2);
      expect(def.decor.every((d) => d.weight > 0)).toBe(true);
      expect(def.music).toMatchObject({ day: `${id}_day`, night: `${id}_night` });
    }
  });

  it('les biomes se distinguent : relief et décor différents', () => {
    expect(BIOME_DEFS.mountain.terrain.amplitude).toBeGreaterThan(
      BIOME_DEFS.countryside.terrain.amplitude,
    );
    expect(BIOME_DEFS.city.terrain.amplitude).toBeLessThan(
      BIOME_DEFS.countryside.terrain.amplitude,
    );
    const kinds = (id: keyof typeof BIOME_DEFS) => new Set(BIOME_DEFS[id].decor.map((d) => d.kind));
    expect(kinds('city')).not.toEqual(kinds('forest'));
  });
});

describe('Mélange de biomes le long d’une branche', () => {
  it('une branche vers un autre biome se mélange sur ≈ 80 m après la pointe', () => {
    const main = new TrackGenerator(createRng(1), { biome: 'countryside' });
    for (let i = 0; i < 10; i++) main.next();
    const junctionS = main.s;
    const branch = main.fork(createRng(2), { biome: 'forest' });
    const segs = Array.from({ length: 40 }, () => branch.next());
    const w = newBiomeWeights();
    const weightAt = (s: number) => {
      const seg = segs.find((g) => s >= g.startS && s <= g.startS + g.length)!;
      biomeWeightsAt(seg, s - seg.startS, w);
      return w;
    };
    expect(weightAt(junctionS + 5).countryside).toBeCloseTo(1, 6);
    expect(weightAt(junctionS + BLEND_DELAY + BLEND_LENGTH / 2).forest).toBeCloseTo(0.5, 6);
    expect(weightAt(junctionS + BLEND_DELAY + BLEND_LENGTH + 5).forest).toBeCloseTo(1, 6);
  });

  it('une branche qui garde son biome reste pure', () => {
    const main = new TrackGenerator(createRng(1), { biome: 'city' });
    main.next();
    const branch = main.fork(createRng(2), { biome: 'city' });
    const seg = branch.next();
    const w = newBiomeWeights();
    biomeWeightsAt(seg, 1, w);
    expect(w.city).toBe(1);
    expect(w.forest + w.mountain + w.countryside).toBe(0);
  });

  it('l’abscisse de lignée suit le chemin, branche comprise', () => {
    const main = new TrackGenerator(createRng(3));
    const a = main.next();
    const b = main.next();
    expect(a.startS).toBe(0);
    expect(b.startS).toBeCloseTo(a.length, 12);
    const branch = main.fork(createRng(4), { biome: 'forest' });
    expect(branch.next().startS).toBeCloseTo(a.length + b.length, 12);
  });
});
