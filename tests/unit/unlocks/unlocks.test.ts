import { describe, expect, it } from 'vitest';
import { CINEMATIC_SECONDS, type Cinematic } from '../../../src/unlocks/SurpriseQueue';
import { Unlocks } from '../../../src/unlocks/Unlocks';
import type { ProgressSnapshot, SurpriseId } from '../../../src/unlocks/UnlockRules';

const NOTHING: ProgressSnapshot = {
  firstGoal: false,
  alphabetComplete: false,
  stations: 0,
  nights: 0,
  whistles: 0,
  biomesSeen: ['countryside'],
};

function setup(progress: ProgressSnapshot = NOTHING) {
  const saved: SurpriseId[] = [];
  const shown: Cinematic[] = [];
  const unlocks = new Unlocks({
    progress: () => progress,
    saved: () => saved,
    persist: (ids) => saved.push(...ids),
    show: (c) => shown.push(c),
    hide: () => {},
  });
  return { unlocks, saved, shown };
}

describe('fête de page dans la file des surprises (addendum 0.3 §7)', () => {
  it('se joue comme une cinématique, sans rien enregistrer', () => {
    const { unlocks, saved, shown } = setup();
    unlocks.celebratePage('places');
    unlocks.update(0.1, true, true);
    expect(shown).toEqual(['page:places']);
    expect(unlocks.showing).toBe('page:places');
    expect(saved).toEqual([]);
    unlocks.update(CINEMATIC_SECONDS, true, true);
    expect(unlocks.showing).toBeNull();
  });

  it('ne chevauche jamais une surprise : elle attend son tour', () => {
    const { unlocks, shown } = setup({ ...NOTHING, nights: 1 });
    unlocks.check();
    unlocks.celebratePage('sky');
    unlocks.update(0.1, true, true);
    unlocks.update(CINEMATIC_SECONDS - 1, true, true);
    expect(shown).toHaveLength(1);
    unlocks.update(1, true, true);
    unlocks.update(0.1, true, true);
    expect(shown.at(-1)).toBe('page:sky');
  });

  it('jamais hors de la voie', () => {
    const { unlocks, shown } = setup();
    unlocks.celebratePage('friends');
    unlocks.update(10, true, false);
    expect(shown).toEqual([]);
  });
});
