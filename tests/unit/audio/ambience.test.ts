import { describe, expect, it } from 'vitest';
import {
  AMBIENCE_LAYERS,
  ambienceMix,
  newAmbienceMix,
  weatherAmbience,
} from '../../../src/audio/ambience';
import { newBiomeWeights, type BiomeWeights } from '../../../src/world/biomeBlend';
import { BIOMES, type BiomeId } from '../../../src/world/biomeIds';

const only = (id: BiomeId): BiomeWeights => {
  const w = newBiomeWeights();
  for (const b of BIOMES) w[b] = b === id ? 1 : 0;
  return w;
};

describe('Ambiances par biome et par heure (GDD §17.2)', () => {
  it('campagne : oiseaux et vent le jour, grillons la nuit', () => {
    const day = ambienceMix(only('countryside'), 0, newAmbienceMix());
    expect(day.birds).toBeGreaterThan(0.3);
    expect(day.wind).toBeGreaterThan(0.1);
    expect(day.crickets).toBe(0);
    const night = ambienceMix(only('countryside'), 1, newAmbienceMix());
    expect(night.crickets).toBeGreaterThan(0.3);
    expect(night.birds).toBe(0);
  });

  it('forêt : feuillage et ruisseau ; montagne : vent et cloches ; ville : rumeur et carillons', () => {
    const forest = ambienceMix(only('forest'), 0, newAmbienceMix());
    expect(forest.leaves).toBeGreaterThan(0.2);
    expect(forest.stream).toBeGreaterThan(0.2);
    const mountain = ambienceMix(only('mountain'), 0, newAmbienceMix());
    expect(mountain.wind).toBeGreaterThan(0.3);
    expect(mountain.bells).toBeGreaterThan(0.2);
    const city = ambienceMix(only('city'), 0, newAmbienceMix());
    expect(city.city).toBeGreaterThan(0.2);
    expect(city.chimes).toBeGreaterThan(0.1);
    expect(city.birds).toBeLessThan(forest.birds + 1e-9);
  });

  it('grillons la nuit dans tous les biomes', () => {
    for (const b of BIOMES) {
      expect(ambienceMix(only(b), 1, newAmbienceMix()).crickets).toBeGreaterThan(0);
    }
  });

  it('fondu entre biomes et au crépuscule, niveaux entre 0 et 1', () => {
    const half = newBiomeWeights();
    for (const b of BIOMES) half[b] = 0;
    half.countryside = 0.5;
    half.forest = 0.5;
    const mixed = ambienceMix(half, 0, newAmbienceMix());
    const country = ambienceMix(only('countryside'), 0, newAmbienceMix());
    const forest = ambienceMix(only('forest'), 0, newAmbienceMix());
    expect(mixed.leaves).toBeCloseTo((country.leaves + forest.leaves) / 2, 6);
    const dusk = ambienceMix(only('countryside'), 0.5, newAmbienceMix());
    expect(dusk.birds).toBeGreaterThan(0);
    expect(dusk.birds).toBeLessThan(country.birds);
    expect(dusk.crickets).toBeGreaterThan(0);
    for (const n of [0, 0.3, 0.7, 1]) {
      for (const b of BIOMES) {
        const m = ambienceMix(only(b), n, newAmbienceMix());
        for (const layer of AMBIENCE_LAYERS) {
          expect(m[layer]).toBeGreaterThanOrEqual(0);
          expect(m[layer]).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('aucun biome (dépôt) : silence', () => {
    const none = newBiomeWeights();
    for (const b of BIOMES) none[b] = 0;
    const m = ambienceMix(none, 0, newAmbienceMix());
    for (const layer of AMBIENCE_LAYERS) expect(m[layer]).toBe(0);
  });
});

describe('Ambiance de la météo (addendum 0.3 §4)', () => {
  const day = (id: BiomeId) => ambienceMix(only(id), 0, newAmbienceMix());

  it('la pluie ne dépend d’aucun biome : jamais sans averse', () => {
    for (const b of BIOMES) {
      expect(day(b).rain).toBe(0);
      expect(ambienceMix(only(b), 1, newAmbienceMix()).rain).toBe(0);
    }
  });

  it('pendant l’averse : la couche de pluie monte, les oiseaux baissent sans se taire', () => {
    const clear = day('countryside');
    const birds = clear.birds;
    const wind = clear.wind;
    const wet = weatherAmbience(clear, 1, 1);
    expect(wet).toBe(clear);
    // 17 novembre 2026 : à 0,6, la pluie couvrait les voix.
    expect(wet.rain).toBeGreaterThan(0.2);
    expect(wet.rain).toBeLessThanOrEqual(0.35);
    expect(wet.birds).toBeLessThan(birds * 0.5);
    expect(wet.birds).toBeGreaterThan(0);
    expect(wet.wind).toBe(wind);
  });

  it('la pluie suit les gouttes, les oiseaux suivent le ciel couvert', () => {
    // Le ciel se couvre : pas encore de gouttes, les oiseaux baissent déjà.
    const clouding = weatherAmbience(day('countryside'), 0, 0.5);
    expect(clouding.rain).toBe(0);
    expect(clouding.birds).toBeLessThan(day('countryside').birds);
    const light = weatherAmbience(day('countryside'), 0.5, 1).rain;
    expect(light).toBeGreaterThan(0);
    expect(light).toBeLessThan(weatherAmbience(day('countryside'), 1, 1).rain);
  });

  it('la neige est silencieuse (aucune goutte), les oiseaux baissent quand même', () => {
    const snowy = weatherAmbience(day('mountain'), 0, 1);
    expect(snowy.rain).toBe(0);
    expect(snowy.birds).toBeLessThan(day('mountain').birds);
  });

  it('temps clair : rien ne change', () => {
    expect(weatherAmbience(day('forest'), 0, 0)).toEqual(day('forest'));
  });
});
