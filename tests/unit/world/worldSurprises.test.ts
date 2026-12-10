import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { BiomeId } from '../../../src/world/biomeIds';
import { WorldSurprises } from '../../../src/world/WorldSurprises';

function setup(night = true, biome: BiomeId = 'city') {
  const state = { night, biome, shows: 0, rainbow: [] as boolean[], rare: [] as BiomeId[][] };
  const surprises = new WorldSurprises(createRng(1), {
    night: () => state.night,
    biome: () => state.biome,
    fireworks: () => state.shows++,
    rainbowTrack: (on) => state.rainbow.push(on),
    rareBiomes: (ids) => state.rare.push([...ids]),
  });
  const run = (seconds: number) => {
    for (let t = 0; t < seconds; t += 0.1) surprises.fixedUpdate(0.1);
  };
  return { state, surprises, run };
}

describe('Surprises dans le monde (addendum 0.4, WorldSurprises)', () => {
  it('feux d’artifice la nuit, une fois débloqués, là où le biome en tire (la ville)', () => {
    const locked = setup();
    locked.run(60);
    expect(locked.state.shows).toBe(0);

    const city = setup();
    city.surprises.setCityFireworks(true);
    city.run(60);
    expect(city.state.shows).toBeGreaterThan(1);
    expect(city.surprises.stats()).toEqual({ cityFireworks: 1 });

    for (const [night, biome] of [
      [false, 'city'],
      [true, 'forest'],
    ] as const) {
      const other = setup(night, biome);
      other.surprises.setCityFireworks(true);
      other.run(60);
      expect(other.state.shows, `${biome} ${night ? 'nuit' : 'jour'}`).toBe(0);
    }
  });

  it('voie arc-en-ciel et biomes rares : transmis tels quels au monde', () => {
    const { state, surprises } = setup();
    surprises.setRainbowTrack(true);
    surprises.setRareBiomes(['forest']);
    expect(state.rainbow).toEqual([true]);
    expect(state.rare).toEqual([['forest']]);
  });
});
