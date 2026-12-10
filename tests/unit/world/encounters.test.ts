import { describe, expect, it } from 'vitest';
import { EncounterWatch, type Encounter, type EncounterScene } from '../../../src/world/encounters';

const calm: EncounterScene = {
  feature: null,
  night: false,
  precipitation: null,
  rainbow: false,
  landmark: null,
};

/** Fait passer la veille par ces scènes ; renvoie ce qu'elle a signalé. */
function watch(...scenes: Partial<EncounterScene>[]): Encounter[] {
  const w = new EncounterWatch();
  const seen: Encounter[] = [];
  for (const s of scenes) w.update({ ...calm, ...s }, (e) => seen.push(e));
  return seen;
}

describe('rencontres du train : ce qui commence, une fois', () => {
  it('rien ne se passe : rien à signaler', () => {
    expect(watch({}, {}, {})).toEqual([]);
  });

  it('la nuit tombe : signalée une fois, et de nouveau la nuit suivante', () => {
    expect(watch({}, { night: true }, { night: true })).toEqual([{ kind: 'night' }]);
    expect(watch({ night: true }, {}, { night: true })).toHaveLength(2);
  });

  it('partir de nuit, c’est voir la nuit', () => {
    expect(watch({ night: true })).toEqual([{ kind: 'night' }]);
  });

  it('une averse commence : pluie ou neige, pas à l’éclaircie', () => {
    expect(watch({}, { precipitation: 'rain' }, { precipitation: 'rain' }, {})).toEqual([
      { kind: 'weather', weather: 'rain' },
    ]);
    expect(watch({ precipitation: 'snow' })).toEqual([{ kind: 'weather', weather: 'snow' }]);
  });

  it('un arc-en-ciel apparaît', () => {
    expect(watch({}, { rainbow: true }, { rainbow: true })).toEqual([{ kind: 'rainbow' }]);
  });

  it('le train entre sur un pont, puis dans un tunnel : chaque pièce une fois', () => {
    expect(watch({ feature: 'bridge' }, { feature: 'bridge' }, {}, { feature: 'tunnel' })).toEqual([
      { kind: 'feature', feature: 'bridge' },
      { kind: 'feature', feature: 'tunnel' },
    ]);
  });

  it('une oasis en vue : signalée une fois, tant qu’elle reste en vue (addendum 0.4)', () => {
    expect(
      watch({}, { landmark: 'oasis' }, { landmark: 'oasis' }, {}, { landmark: 'oasis' }),
    ).toEqual([
      { kind: 'landmark', landmark: 'oasis' },
      { kind: 'landmark', landmark: 'oasis' },
    ]);
  });

  it('deux choses à la fois : les deux sont signalées', () => {
    expect(watch({ feature: 'viaduct', rainbow: true })).toEqual([
      { kind: 'feature', feature: 'viaduct' },
      { kind: 'rainbow' },
    ]);
  });
});
