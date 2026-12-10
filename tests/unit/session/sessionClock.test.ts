import { describe, expect, it } from 'vitest';
import type { AutoUnlock, SessionRecord } from '../../../src/save/schema';
import { nextMorning, SessionClock } from '../../../src/session/SessionClock';

const MIN = 60_000;
/** 8 novembre 2026, 18 h (heure locale). */
const T0 = new Date(2026, 10, 8, 18, 0).getTime();

/** Horloge manuelle et sauvegarde en mémoire, comme le jeu les branche. */
function setup(
  opts: { record?: SessionRecord; minutes?: number; auto?: AutoUnlock; now?: number } = {},
) {
  const env = {
    now: opts.now ?? T0,
    saved: opts.record ?? ({ state: 'idle' } as SessionRecord),
    writes: 0,
  };
  const make = (): SessionClock =>
    new SessionClock({
      record: env.saved,
      durationMs: (opts.minutes ?? 10) * MIN,
      autoUnlock: opts.auto ?? 'never',
      now: () => env.now,
      persist: (r) => {
        env.saved = r;
        env.writes++;
      },
    });
  return { env, clock: make(), reload: make };
}

describe('SessionClock — minutage absolu (addendum 0.1.1 §P2)', () => {
  it('la session commence au premier A, pas au chargement', () => {
    const { env, clock } = setup();
    env.now += 5 * MIN;
    expect(clock.record).toEqual({ state: 'idle' });
    expect(clock.left).toBe(1);
    clock.begin();
    expect(clock.record).toEqual({
      state: 'running',
      startedAt: T0 + 5 * MIN,
      endsAt: T0 + 15 * MIN,
    });
    expect(env.saved).toEqual(clock.record);
  });

  it('le temps s’écoule quoi que fasse le jeu : échu à T + 10 min, pas avant', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now = T0 + 5 * MIN;
    expect(clock.left).toBeCloseTo(0.5);
    env.now = T0 + 10 * MIN - 1;
    expect(clock.timeUp).toBe(false);
    env.now = T0 + 10 * MIN;
    expect(clock.timeUp).toBe(true);
    expect(clock.left).toBe(0);
  });

  it('un nouvel appui sur A ne repousse pas l’échéance', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now += 3 * MIN;
    clock.begin();
    expect(clock.record).toMatchObject({ endsAt: T0 + 10 * MIN });
    expect(env.writes).toBe(1);
  });

  it('F5 en cours de session : même échéance', () => {
    const { env, clock, reload } = setup();
    clock.begin();
    env.now = T0 + 4 * MIN;
    const again = reload();
    expect(again.record).toEqual({ state: 'running', startedAt: T0, endsAt: T0 + 10 * MIN });
    again.begin();
    env.now = T0 + 10 * MIN;
    expect(again.timeUp).toBe(true);
  });

  it('rechargé après l’échéance : verrouillé depuis l’échéance', () => {
    const { env, clock, reload } = setup();
    clock.begin();
    env.now = T0 + 25 * MIN;
    const again = reload();
    expect(again.record).toEqual({ state: 'locked', since: T0 + 10 * MIN });
    expect(env.saved).toEqual(again.record);
    expect(again.locked).toBe(true);
  });

  it('minuteur désactivé : rien ne commence, rien ne s’affiche, rien ne finit', () => {
    const { env, clock } = setup({ minutes: 0 });
    clock.begin();
    env.now += 600 * MIN;
    expect(clock.record).toEqual({ state: 'idle' });
    expect(clock.left).toBeNull();
    expect(clock.timeUp).toBe(false);
    expect(clock.update()).toBeNull();
  });

  it('le parent change le minuteur en cours de session : le compte repart de zéro', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now = T0 + 6 * MIN;
    clock.setDuration(20 * MIN);
    expect(clock.record).toEqual({
      state: 'running',
      startedAt: T0 + 6 * MIN,
      endsAt: T0 + 26 * MIN,
    });
    expect(clock.left).toBe(1);
    clock.setDuration(0);
    expect(clock.record).toEqual({ state: 'idle' });
  });

  it('une fin déjà commencée n’est pas annulée par un changement de minuteur', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now = T0 + 11 * MIN;
    clock.setDuration(20 * MIN);
    expect(clock.timeUp).toBe(true);
    clock.setDuration(0);
    expect(clock.timeUp).toBe(true);
  });

  it('« Encore un petit tour ! » une fois, à 2 minutes de la fin', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now = T0 + 8 * MIN - 1;
    expect(clock.update()).toBeNull();
    expect(clock.warning).toBe(false);
    env.now = T0 + 8 * MIN;
    expect(clock.update()).toBe('almostDone');
    expect(clock.warning).toBe(true);
    env.now += 10_000;
    expect(clock.update()).toBeNull();
    env.now = T0 + 10 * MIN;
    expect(clock.warning).toBe(false);
  });

  it('échéance franchie d’un coup (onglet masqué) : pas d’« Encore un petit tour »', () => {
    const { env, clock } = setup();
    clock.begin();
    env.now = T0 + 12 * MIN;
    expect(clock.update()).toBeNull();
  });
});

describe('SessionClock — verrou (addendum 0.1.1 §P3)', () => {
  it('verrouillé après « Bonne nuit » : écrit, et A ne relance rien', () => {
    const { env, clock, reload } = setup();
    clock.begin();
    env.now = T0 + 10 * MIN + 30_000;
    clock.lock();
    expect(env.saved).toEqual({ state: 'locked', since: T0 + 10 * MIN + 30_000 });
    clock.begin();
    expect(clock.locked).toBe(true);
    expect(reload().locked).toBe(true);
  });

  it('l’addition résolue lève le verrou ; la session suivante commence au prochain A', () => {
    const { env, clock } = setup();
    clock.lock();
    clock.unlock();
    expect(clock.record).toEqual({ state: 'idle' });
    env.now += MIN;
    clock.begin();
    expect(clock.record).toMatchObject({ state: 'running', startedAt: T0 + MIN });
  });

  it('« Jamais » (défaut) : le verrou tient le lendemain', () => {
    const { env, clock } = setup();
    clock.lock();
    env.now += 48 * 60 * MIN;
    expect(clock.update()).toBeNull();
    expect(clock.locked).toBe(true);
  });

  it('« Le lendemain à 7 h » : levé le jour suivant à 7 h, pas avant', () => {
    const { env, clock } = setup({ auto: 'nextMorning' });
    clock.lock();
    env.now = new Date(2026, 10, 9, 6, 59).getTime();
    expect(clock.update()).toBeNull();
    env.now = new Date(2026, 10, 9, 7, 0).getTime();
    expect(clock.update()).toBe('unlocked');
    expect(env.saved).toEqual({ state: 'idle' });
  });

  it('le parent choisit « le lendemain à 7 h » pendant le verrou : il s’applique', () => {
    const { env, clock } = setup();
    clock.lock();
    env.now = new Date(2026, 10, 9, 8, 0).getTime();
    expect(clock.update()).toBeNull();
    clock.setAutoUnlock('nextMorning');
    expect(clock.update()).toBe('unlocked');
  });

  it('au chargement, un verrou de la veille est levé si l’heure est passée', () => {
    const since = new Date(2026, 10, 8, 20, 0).getTime();
    const now = new Date(2026, 10, 9, 8, 0).getTime();
    const record: SessionRecord = { state: 'locked', since };
    expect(setup({ record, now, auto: 'nextMorning' }).clock.record).toEqual({ state: 'idle' });
    expect(setup({ record, now, auto: 'never' }).clock.locked).toBe(true);
  });
});

describe('nextMorning — le jour calendaire suivant, à 7 h', () => {
  it('verrouillé le soir : le lendemain à 7 h', () => {
    expect(nextMorning(new Date(2026, 10, 8, 23, 0).getTime())).toBe(
      new Date(2026, 10, 9, 7, 0).getTime(),
    );
  });

  it('verrouillé tôt le matin ou après minuit : le jour suivant, pas le même jour', () => {
    expect(nextMorning(new Date(2026, 10, 9, 6, 0).getTime())).toBe(
      new Date(2026, 10, 10, 7, 0).getTime(),
    );
    expect(nextMorning(new Date(2026, 10, 9, 0, 30).getTime())).toBe(
      new Date(2026, 10, 10, 7, 0).getTime(),
    );
  });

  it('fin de mois et d’année', () => {
    expect(nextMorning(new Date(2026, 11, 31, 19, 0).getTime())).toBe(
      new Date(2027, 0, 1, 7, 0).getTime(),
    );
  });
});
