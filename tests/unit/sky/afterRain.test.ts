import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { rainbowArch } from '../../../src/sky/rainbow';
import { RainbowView } from '../../../src/sky/RainbowView';
import {
  stageWeather,
  Weather,
  type WeatherContext,
  type WeatherStage,
} from '../../../src/sky/weather';

const STEP = 0.25;
const OPEN: WeatherContext = {
  daylightLeft: Infinity,
  sheltered: false,
  busy: false,
  snow: 0,
  sprinkles: 0,
  dry: 0,
};
const MOUNTAIN: WeatherContext = { ...OPEN, snow: 1 };
const CANDY: WeatherContext = { ...OPEN, sprinkles: 1 };
const ARCH = rainbowArch({ x: 100, z: 0, heading: 0 }, 0);

/** Une scène de test : le vrai arc-en-ciel (partagé avec le copilote), les répliques relevées. */
function stage() {
  const rainbow = new RainbowView();
  const said: string[] = [];
  let arches = 0;
  const out: WeatherStage = {
    say: (key) => said.push(key),
    rainbow: () => {
      const started = rainbow.start(ARCH);
      if (started) arches++;
      return started;
    },
  };
  return { rainbow, said, out, arches: () => arches };
}

/** Fait tourner la météo `seconds`, mise en scène comprise. */
function run(w: Weather, out: WeatherStage, seconds: number, ctx = OPEN): void {
  for (let t = 0; t < seconds; t += STEP) stageWeather(w.update(STEP, ctx), out);
}

const weather = (): Weather => new Weather(createRng(4).fork('weather'));

describe('Après la pluie (addendum 0.3 §5) : l’arc-en-ciel', () => {
  it('à l’éclaircie d’une averse de pluie, l’arche apparaît et la voix le dit, une fois', () => {
    const s = stage();
    const w = weather();
    w.force('rain');
    run(w, s.out, 10);
    expect(s.rainbow.active).toBe(false);
    expect(s.said).toEqual([]);
    run(w, s.out, 110);
    expect(w.phase).toBe('clear');
    expect(s.arches()).toBe(1);
    expect(s.rainbow.active).toBe(true);
    expect(s.said).toEqual(['rainStarts', 'rainbowAfterRain']);
  });

  it('pas d’arc-en-ciel tant qu’il pleut', () => {
    const s = stage();
    const w = weather();
    w.force('rain');
    run(w, s.out, 40);
    expect(w.phase).toBe('shower');
    expect(s.rainbow.active).toBe(false);
  });

  it('jamais doublé : si l’arc-en-ciel du copilote est déjà là, rien de plus', () => {
    const s = stage();
    const w = weather();
    w.force('rain');
    run(w, s.out, 40);
    // Le copilote pose le sien pendant l'averse ; il est encore là à l'éclaircie.
    for (let t = 0; t < 120 && w.phase === 'shower'; t += STEP) {
      if (!s.rainbow.active) s.rainbow.start(ARCH);
      stageWeather(w.update(STEP, OPEN), s.out);
    }
    expect(w.phase).toBe('clearing');
    expect(s.arches()).toBe(0);
    expect(s.said).toEqual(['rainStarts']);
  });

  it('pas d’arc-en-ciel après la neige', () => {
    const s = stage();
    const w = weather();
    w.force('snow');
    run(w, s.out, 120, MOUNTAIN);
    expect(w.phase).toBe('clear');
    expect(s.said).toEqual(['snowStarts']);
    expect(s.rainbow.active).toBe(false);
  });

  it('pas d’arc-en-ciel quand l’éclaircie est provoquée (fin de session, retour au dépôt)', () => {
    const s = stage();
    const w = weather();
    w.force('rain');
    run(w, s.out, 40);
    w.stop();
    run(w, s.out, 30);
    expect(w.phase).toBe('clear');
    expect(s.rainbow.active).toBe(false);
    expect(s.said).toEqual(['rainStarts']);
  });

  it('après les vermicelles aussi (Bonbons, addendum 0.4 jalon E)', () => {
    const s = stage();
    const w = weather();
    run(w, s.out, 1200, CANDY);
    expect(s.said.slice(0, 2)).toEqual(['sprinklesStarts', 'rainbowAfterRain']);
    expect(s.arches()).toBeGreaterThanOrEqual(1);
  });
});
