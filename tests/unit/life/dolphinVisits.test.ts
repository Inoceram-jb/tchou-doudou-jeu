import { describe, expect, it } from 'vitest';
import { DolphinVisits, VISIT_AHEAD } from '../../../src/life/dolphinVisits';
import type { EventContext } from '../../../src/life/SpontaneousEvents';
import { sea } from '../../../src/world/biomeDefs/sea';

const ctx = (over: Partial<EventContext> = {}): EventContext => ({
  biome: 'sea',
  night: false,
  crossingAhead: null,
  seaBridgeAhead: 30,
  speed: 8,
  ...over,
});

describe('Les dauphins à chaque visite de la mer (0.4 D)', () => {
  it('de jour, le banc vient au premier pont du chemin, à 20-200 m devant le train', () => {
    const visits = new DolphinVisits();
    expect(visits.update(ctx({ seaBridgeAhead: null }))).toBe(false);
    expect(visits.update(ctx({ seaBridgeAhead: VISIT_AHEAD[0] - 1 }))).toBe(false);
    expect(visits.update(ctx({ seaBridgeAhead: VISIT_AHEAD[1] + 1 }))).toBe(false);
    expect(visits.update(ctx({ night: true }))).toBe(false);
    expect(visits.update(ctx())).toBe(true);
    // Le premier pont après le port (îles de 20 m au moins) est dans la fenêtre.
    expect(sea.featureRules?.spacing[0]).toBeGreaterThanOrEqual(VISIT_AHEAD[0]);
  });

  it('une fois par visite ; à la visite suivante, il revient', () => {
    const visits = new DolphinVisits();
    expect(visits.update(ctx())).toBe(true);
    visits.came();
    expect(visits.update(ctx())).toBe(false);
    expect(visits.update(ctx({ biome: 'countryside' }))).toBe(false);
    expect(visits.update(ctx())).toBe(true);
  });

  it('tant qu’il n’a pas pu venir, il reste attendu', () => {
    const visits = new DolphinVisits();
    expect(visits.update(ctx())).toBe(true);
    expect(visits.update(ctx({ seaBridgeAhead: null }))).toBe(false);
    expect(visits.update(ctx())).toBe(true);
  });
});
