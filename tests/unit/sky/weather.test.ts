import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { DayNightCycle, PHASE_SECONDS } from '../../../src/sky/DayNightCycle';
import {
  SHOWER_DAYLIGHT,
  WEATHER,
  Weather,
  type Precipitation,
  type WeatherContext,
  type WeatherEvent,
  type WeatherPhase,
} from '../../../src/sky/weather';
import { newBiomeWeights, type BiomeWeights } from '../../../src/world/biomeBlend';
import { BIOMES, type BiomeId } from '../../../src/world/biomeIds';
import { weatherShares } from '../../../src/world/WorldWeather';

const STEP = 0.25;
const OPEN: WeatherContext = {
  daylightLeft: Infinity,
  sheltered: false,
  busy: false,
  snow: 0,
  sprinkles: 0,
  dry: 0,
};

const weather = (seed = 7): Weather => new Weather(createRng(seed).fork('weather'));

interface Shower {
  /** Début du ciel qui se couvre, début et fin de l'averse, retour du ciel clair (s). */
  clouds: number;
  start: number;
  end: number;
  clear: number;
  kind: WeatherEvent;
}

/** Fait tourner la météo `seconds` et relève ses averses ; `ctx(t)` : le contexte à l'instant t. */
function record(
  w: Weather,
  seconds: number,
  ctx: (t: number) => WeatherContext = () => OPEN,
): Shower[] {
  const showers: Shower[] = [];
  let before: WeatherPhase = w.phase;
  let clouds = 0;
  for (let t = STEP; t <= seconds; t += STEP) {
    const event = w.update(STEP, ctx(t));
    if (before === 'clear' && w.phase === 'clouding') clouds = t;
    if (event?.endsWith('Starts'))
      showers.push({ clouds, start: t, end: Number.NaN, clear: Number.NaN, kind: event });
    const last = showers.at(-1);
    if (last && before === 'shower' && w.phase === 'clearing') last.end = t;
    if (last && before === 'clearing' && w.phase === 'clear') last.clear = t;
    before = w.phase;
  }
  return showers;
}

describe('Calendrier des averses (addendum 0.3 §4)', () => {
  it('même seed ⇒ mêmes averses ; autre seed ⇒ autres averses', () => {
    const a = record(weather(7), 3600);
    expect(record(weather(7), 3600)).toEqual(a);
    expect(record(weather(8), 3600)).not.toEqual(a);
    expect(a.length).toBeGreaterThan(3);
  });

  it('jamais dans les 2 premières minutes, puis une toutes les 6 à 10 minutes', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const showers = record(weather(seed), 3600);
      const first = showers[0] as Shower;
      expect(first.clouds).toBeGreaterThanOrEqual(WEATHER.firstAfter);
      expect(first.clouds).toBeLessThanOrEqual(WEATHER.firstBefore + STEP);
      for (let i = 1; i < showers.length; i++) {
        const gap = (showers[i] as Shower).clouds - (showers[i - 1] as Shower).clear;
        expect(gap).toBeGreaterThanOrEqual(WEATHER.interval[0] - STEP);
        expect(gap).toBeLessThanOrEqual(WEATHER.interval[1] + STEP);
      }
    }
  });

  it('le ciel se couvre 10 s, il pleut 60 à 90 s, l’éclaircie dure 10 s', () => {
    const durations = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      for (const s of record(weather(seed), 3600)) {
        if (Number.isNaN(s.clear)) continue;
        expect(s.start - s.clouds).toBeCloseTo(WEATHER.clouding, 5);
        expect(s.end - s.start).toBeGreaterThanOrEqual(WEATHER.shower[0] - STEP);
        expect(s.end - s.start).toBeLessThanOrEqual(WEATHER.shower[1] + STEP);
        expect(s.clear - s.end).toBeCloseTo(WEATHER.clearing, 5);
        durations.add(Math.round(s.end - s.start));
      }
    }
    expect(durations.size).toBeGreaterThan(5);
  });

  it('une à deux averses par session de 15 minutes, en « toujours le jour »', () => {
    const counts = [];
    for (let seed = 1; seed <= 60; seed++) counts.push(record(weather(seed), 900).length);
    expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    expect(counts.filter((c) => c >= 1).length).toBe(60);
  });

  it('avec le cycle jour/nuit : une à deux averses par session de 15 minutes, souvent tôt', () => {
    // Le premier jour ne dure que 340 s et une averse en demande 110 : celle qui ne peut pas
    // commencer avant le crépuscule attend le lendemain matin (vers 10 min de jeu).
    let early = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const cycle = new DayNightCycle();
      const showers = record(weather(seed), 900, () => {
        cycle.update(STEP);
        return { ...OPEN, daylightLeft: cycle.daylightLeft };
      });
      expect(showers.length).toBeGreaterThanOrEqual(1);
      expect(showers.length).toBeLessThanOrEqual(2);
      if ((showers[0] as Shower).start < 300) early++;
    }
    // Plus d'une session sur trois a sa première averse dans les 5 premières minutes.
    expect(early).toBeGreaterThan(200 / 3);
  });

  it('couverture et gouttes : rien par temps clair, pleines au cœur de l’averse', () => {
    const w = weather(3);
    expect(w.phase).toBe('clear');
    expect(w.cover).toBe(0);
    expect(w.fall).toBe(0);
    let fullRain = false;
    let cloudsBeforeRain = false;
    for (let t = 0; t < 1200; t += STEP) {
      w.update(STEP, OPEN);
      expect(w.cover).toBeGreaterThanOrEqual(0);
      expect(w.cover).toBeLessThanOrEqual(1);
      if (w.phase === 'clear') expect(w.cover + w.fall).toBe(0);
      if (w.phase === 'clouding') expect(w.fall).toBe(0);
      if (w.phase === 'clouding' && w.cover > 0.5) cloudsBeforeRain = true;
      if (w.phase === 'shower' && w.fall === 1 && w.cover === 1) fullRain = true;
    }
    expect(cloudsBeforeRain).toBe(true);
    expect(fullRain).toBe(true);
  });
});

describe('Une averse ne commence que si tout s’y prête', () => {
  it('pas de jour, ou trop peu de jour pour la finir : pas d’averse', () => {
    const tooLate = { ...OPEN, daylightLeft: SHOWER_DAYLIGHT - 1 };
    expect(record(weather(5), 3600, () => tooLate)).toEqual([]);
    expect(record(weather(5), 3600, () => ({ ...OPEN, daylightLeft: 0 }))).toEqual([]);
    expect(SHOWER_DAYLIGHT).toBe(WEATHER.clouding + WEATHER.shower[1] + WEATHER.clearing);
  });

  it('en gare, dans un tunnel, pendant un moment d’éveil : elle attend, puis commence', () => {
    for (const blocked of [
      { ...OPEN, sheltered: true },
      { ...OPEN, busy: true },
    ]) {
      expect(record(weather(5), 3600, () => blocked)).toEqual([]);
      const showers = record(weather(5), 3600, (t) => (t < 1000 ? blocked : OPEN));
      expect((showers[0] as Shower).clouds).toBeGreaterThanOrEqual(1000);
      expect((showers[0] as Shower).clouds).toBeLessThanOrEqual(1000 + WEATHER.retry + STEP);
    }
  });

  it('avec le vrai cycle : jamais d’averse au crépuscule, la nuit ni à l’aube', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const cycle = new DayNightCycle();
      const w = weather(seed);
      let showers = 0;
      for (let t = 0; t < 3600; t += STEP) {
        cycle.update(STEP);
        const event = w.update(STEP, { ...OPEN, daylightLeft: cycle.daylightLeft });
        if (event === 'rainStarts') showers++;
        if (w.phase !== 'clear') {
          expect(cycle.phase).toBe('day');
          expect(cycle.nightness).toBeLessThan(0.05);
        }
      }
      expect(showers).toBeGreaterThanOrEqual(2);
    }
  });

  it('`daylightLeft` : secondes avant le crépuscule, 0 hors du jour, infini en « toujours le jour »', () => {
    const cycle = new DayNightCycle();
    cycle.setTime(100);
    expect(cycle.daylightLeft).toBe(PHASE_SECONDS.day - 100);
    for (const t of [PHASE_SECONDS.day, 400, 500, 590]) {
      cycle.setTime(t);
      expect(cycle.daylightLeft).toBe(0);
    }
    cycle.mode = 'day';
    expect(cycle.daylightLeft).toBe(Infinity);
    // Fin de session : le ciel passe au crépuscule, même en « toujours le jour ».
    cycle.settle(20);
    expect(cycle.daylightLeft).toBe(0);
  });

  it('le copilote avance l’heure : plus de jour devant soi', () => {
    const cycle = new DayNightCycle();
    cycle.setTime(100);
    cycle.fastForward();
    expect(cycle.daylightLeft).toBe(0);
  });
});

describe('Fins d’averse', () => {
  /** Avance jusqu'à ce que la météo soit dans cette phase. */
  function until(w: Weather, phase: WeatherPhase, ctx = OPEN): void {
    for (let t = 0; t < 3600 && w.phase !== phase; t += STEP) w.update(STEP, ctx);
    expect(w.phase).toBe(phase);
  }

  it('fin de session ou retour au dépôt (`stop`) : éclaircie tout de suite, sans à-coup', () => {
    const w = weather(4);
    until(w, 'shower');
    for (let t = 0; t < 20; t += STEP) w.update(STEP, OPEN);
    const cover = w.cover;
    const fall = w.fall;
    w.stop();
    expect(w.phase).toBe('clearing');
    expect(w.cover).toBe(cover);
    expect(w.fall).toBe(fall);
    let event: WeatherEvent | null = null;
    for (let t = 0; t < WEATHER.clearing + 1; t += STEP) event = w.update(STEP, OPEN) ?? event;
    expect(w.phase).toBe('clear');
    expect(w.cover).toBe(0);
    expect(w.fall).toBe(0);
    // Une éclaircie provoquée n'annonce rien (pas d'arc-en-ciel sur le chemin du retour).
    expect(event).toBeNull();
  });

  it('`stop` pendant que le ciel se couvre : il se découvre depuis là où il en était', () => {
    const w = weather(4);
    until(w, 'clouding');
    for (let t = 0; t < 4; t += STEP) w.update(STEP, OPEN);
    const cover = w.cover;
    expect(cover).toBeGreaterThan(0);
    expect(cover).toBeLessThan(1);
    w.stop();
    w.update(STEP, OPEN);
    expect(w.cover).toBeLessThan(cover);
    expect(w.cover).toBeGreaterThan(cover - 0.1);
  });

  it('`stop` par temps clair ne change rien', () => {
    const a = weather(9);
    const b = weather(9);
    b.stop();
    expect(record(b, 1800)).toEqual(record(a, 1800));
  });

  it('la nuit tombe d’un coup (heure avancée) : l’averse s’arrête', () => {
    const w = weather(4);
    until(w, 'shower');
    w.update(STEP, { ...OPEN, daylightLeft: 0 });
    expect(w.phase).toBe('clearing');
  });

  it('une averse qui finit d’elle-même l’annonce (`rainClears`), une seule fois', () => {
    const w = weather(4);
    const events: WeatherEvent[] = [];
    for (let t = 0; t < 900; t += STEP) {
      const e = w.update(STEP, OPEN);
      if (e) events.push(e);
    }
    expect(events.slice(0, 2)).toEqual(['rainStarts', 'rainClears']);
  });
});

describe('Pluie ou neige', () => {
  const MOUNTAIN = { ...OPEN, snow: 0.9 };

  it('neige quand un biome à neige (la montagne) domine sous la loco, pluie ailleurs', () => {
    expect(record(weather(6), 900, () => MOUNTAIN)[0]?.kind).toBe('snowStarts');
    expect(record(weather(6), 900, () => ({ ...OPEN, snow: 0.4 }))[0]?.kind).toBe('rainStarts');
  });

  it('la neige ne change pas le calendrier', () => {
    const times = (list: Shower[]) => list.map((s) => [s.clouds, s.start, s.end]);
    expect(times(record(weather(6), 3600, () => MOUNTAIN))).toEqual(
      times(record(weather(6), 3600)),
    );
  });

  it('le biome change pendant l’averse : la pluie s’efface, puis la neige vient', () => {
    const w = weather(6);
    for (let t = 0; t < 3600 && !(w.phase === 'shower' && w.fall === 1); t += STEP)
      w.update(STEP, OPEN);
    expect([w.kind, w.shown]).toEqual(['rain', 1]);
    const seen: [Precipitation, number][] = [];
    for (let t = 0; t < 8; t += STEP) {
      w.update(STEP, MOUNTAIN);
      seen.push([w.kind, w.shown]);
    }
    // Jamais les deux à la fois : la pluie disparaît, la neige part de rien.
    const swap = seen.findIndex(([kind]) => kind === 'snow');
    const rain = seen.slice(0, swap).map(([, v]) => v);
    const snow = seen.slice(swap).map(([, v]) => v);
    expect(swap * STEP).toBeGreaterThan(1);
    expect(swap * STEP).toBeLessThan(4);
    expect(rain).toEqual([...rain].sort((a, b) => b - a));
    expect(snow).toEqual([...snow].sort((a, b) => a - b));
    expect(Math.min(rain.at(-1) as number, snow[0] as number)).toBeLessThan(0.15);
    expect(seen.at(-1)).toEqual(['snow', 1]);
  });

  it('une averse de neige qui finit s’annonce comme telle (pas d’arc-en-ciel après)', () => {
    const w = weather(6);
    const events: WeatherEvent[] = [];
    for (let t = 0; t < 900; t += STEP) {
      const e = w.update(STEP, MOUNTAIN);
      if (e) events.push(e);
    }
    expect(events.slice(0, 2)).toEqual(['snowStarts', 'snowClears']);
  });
});

describe('Biome sans averse (addendum 0.4 : jamais dans le désert)', () => {
  const DRY = { ...OPEN, dry: 0.6 };

  it('aucune averse ne commence quand un biome sans averse domine ; au-dessous, le calendrier est le même', () => {
    expect(record(weather(7), 3600, () => DRY)).toEqual([]);
    expect(record(weather(7), 3600, () => ({ ...OPEN, dry: 0.4 }))).toEqual(
      record(weather(7), 3600),
    );
  });

  it('en sortant du désert, l’averse attendue arrive dans les secondes qui suivent', () => {
    const open = record(weather(7), 3600)[0] as Shower;
    const late = open.clouds + 30;
    const showers = record(weather(7), 3600, (t) => (t < late ? DRY : OPEN));
    expect(showers[0]?.clouds).toBeGreaterThanOrEqual(late);
    expect(showers[0]?.clouds).toBeLessThanOrEqual(late + WEATHER.retry + STEP);
  });

  it('une averse en cours s’éclaircit quand on y entre, sans rien annoncer (ni arc-en-ciel)', () => {
    for (const phase of ['clouding', 'shower'] as const) {
      const w = weather(6);
      while (w.phase !== phase) w.update(STEP, OPEN);
      const events: (WeatherEvent | null)[] = [];
      for (let t = 0; t < WEATHER.clearing + 1; t += STEP) events.push(w.update(STEP, DRY));
      expect(w.phase, phase).toBe('clear');
      expect(events.filter((e) => e !== null)).toEqual([]);
    }
  });
});

describe('Le désert (addendum 0.4, jalon B) : ce que la voie lit des biomes mêlés', () => {
  const under = (from: BiomeId, to: BiomeId, t: number): WeatherContext => {
    const w = newBiomeWeights();
    w[from] = 1 - t;
    w[to] += t;
    return { ...OPEN, ...weatherShares(w) };
  };

  it('aucune averse ne commence dans le désert, en une heure de jeu', () => {
    expect(record(weather(7), 3600, () => under('desert', 'desert', 1))).toEqual([]);
  });

  it('une averse en cours s’éclaircit quand le train entre dans le désert, sans rien annoncer', () => {
    const w = weather(6);
    while (w.phase !== 'shower') w.update(STEP, under('countryside', 'countryside', 1));
    const events: (WeatherEvent | null)[] = [];
    // L'entrée : le mélange glisse de la campagne au désert sur 10 s, puis reste au désert.
    for (let t = 0; t < 10 + WEATHER.clearing + 1; t += STEP) {
      events.push(w.update(STEP, under('countryside', 'desert', Math.min(1, t / 10))));
    }
    expect(w.phase).toBe('clear');
    expect(events.filter((e) => e !== null)).toEqual([]);
  });

  it('montagne : neige, comme avant ; désert : rien ne tombe', () => {
    expect(weatherShares(newWeights('mountain'))).toEqual({ snow: 1, sprinkles: 0, dry: 0 });
    expect(weatherShares(newWeights('desert'))).toEqual({ snow: 0, sprinkles: 0, dry: 1 });
    expect(weatherShares(newWeights('countryside'))).toEqual({ snow: 0, sprinkles: 0, dry: 0 });
  });
});

describe('Les vermicelles (addendum 0.4, jalon E) : l’averse des Bonbons', () => {
  const CANDY = { ...OPEN, sprinkles: 0.9 };

  it('en Bonbons seulement', () => {
    for (const id of BIOMES) {
      expect(weatherShares(newWeights(id)).sprinkles, id).toBe(id === 'candy' ? 1 : 0);
    }
  });

  it('des vermicelles quand Bonbons domine, au même calendrier que la pluie', () => {
    const candy = record(weather(6), 3600, () => CANDY);
    expect(candy[0]?.kind).toBe('sprinklesStarts');
    const times = (list: Shower[]) => list.map((s) => [s.clouds, s.start, s.end]);
    expect(times(candy)).toEqual(times(record(weather(6), 3600)));
    expect(record(weather(6), 900, () => ({ ...OPEN, sprinkles: 0.4 }))[0]?.kind).toBe(
      'rainStarts',
    );
  });

  it('en sortant de Bonbons pendant l’averse, les vermicelles s’effacent, la pluie vient', () => {
    const w = weather(6);
    while (!(w.phase === 'shower' && w.fall === 1)) w.update(STEP, CANDY);
    expect(w.kind).toBe('sprinkles');
    for (let t = 0; t < 8; t += STEP) w.update(STEP, OPEN);
    expect([w.kind, w.shown]).toEqual(['rain', 1]);
  });

  it('`?weather=sprinkles` : des vermicelles 3 s après le départ, partout', () => {
    const w = weather(2);
    w.force('sprinkles');
    const showers = record(w, 60);
    expect(showers[0]?.clouds).toBeCloseTo(WEATHER.forcedDelay, 5);
    expect(showers[0]?.kind).toBe('sprinklesStarts');
  });
});

function newWeights(id: BiomeId): BiomeWeights {
  const w = newBiomeWeights();
  w[id] = 1;
  return w;
}

describe('Debug `?weather=`', () => {
  it('`rain`, `snow` : averse 3 s après le départ, quel que soit le biome', () => {
    for (const kind of ['rain', 'snow'] as const) {
      const w = weather(2);
      w.force(kind);
      const showers = record(w, 60, () => ({ ...OPEN, snow: kind === 'rain' ? 1 : 0 }));
      expect(showers[0]?.clouds).toBeCloseTo(WEATHER.forcedDelay, 5);
      expect(showers[0]?.kind).toBe(`${kind}Starts`);
      expect(w.kind).toBe(kind);
    }
  });

  it('une averse forcée est neige (ou pluie) dès que le ciel se couvre, sans fondu', () => {
    for (const kind of ['rain', 'snow'] as const) {
      const w = weather(2);
      w.force(kind);
      // Le biome dit l'inverse : seul le forçage compte, et rien ne tombe encore.
      const ctx = { ...OPEN, snow: kind === 'rain' ? 1 : 0 };
      while (w.phase === 'clear') w.update(STEP, ctx);
      expect(w.kind).toBe(kind);
      while (w.fall < 1) w.update(STEP, ctx);
      expect([w.kind, w.shown]).toEqual([kind, 1]);
    }
  });

  it('une averse forcée commence même en gare ou pendant un moment d’éveil', () => {
    const w = weather(2);
    w.force('rain');
    expect(record(w, 60, () => ({ ...OPEN, sheltered: true, busy: true }))).toHaveLength(1);
  });

  it('`clear` : jamais de météo', () => {
    const w = weather(2);
    w.disable();
    expect(record(w, 3600)).toEqual([]);
    expect(w.phase).toBe('clear');
  });
});
