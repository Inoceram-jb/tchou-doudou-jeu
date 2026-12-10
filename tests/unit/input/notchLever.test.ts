import { describe, expect, it } from 'vitest';
import {
  HAND_MS,
  LEVER_TAP_MS,
  LeverHand,
  nearestNotch,
  NotchLever,
} from '../../../src/input/NotchLever';
import { SpeedController, type Notch } from '../../../src/train/SpeedController';

/** Le levier branché sur un vrai `SpeedController`, comme dans le jeu (un appui = un `press`). */
function drive(lever: NotchLever, speed: SpeedController, untilMs: number): number[] {
  const changes: number[] = [];
  for (let t = 0; t <= untilMs; t += 1000 / 60) {
    const control = lever.step(speed.notch, t);
    if (control === null) continue;
    const action = control === 'T_ACCELERATE' ? 'ACCELERATE' : 'BRAKE';
    if (speed.handle(action, 'press', t)) changes.push(speed.notch);
  }
  return changes;
}

describe('NotchLever (addendum 0.8 §1) : le train va au cran touché', () => {
  it('au repos, le levier montre le cran du train et n’appuie sur rien', () => {
    const lever = new NotchLever();
    expect(lever.shown(2)).toBe(2);
    expect(lever.step(2, 0)).toBeNull();
  });

  it('le cran visé s’affiche tout de suite ; le train y monte cran par cran', () => {
    const lever = new NotchLever();
    const speed = new SpeedController();
    lever.aim(3);
    expect(lever.shown(0)).toBe(3);
    expect(drive(lever, speed, 1000)).toEqual([1, 2, 3]);
    expect(speed.notch).toBe(3);
  });

  it('le guépard depuis l’arrêt en moins de 0,7 s', () => {
    const lever = new NotchLever();
    const speed = new SpeedController();
    lever.aim(3);
    drive(lever, speed, 650);
    expect(speed.notch).toBe(3);
  });

  it('le recul est le cran sous l’arrêt : on y descend en freinant', () => {
    const lever = new NotchLever();
    const speed = new SpeedController();
    speed.forceNotch(2);
    lever.aim(-1);
    expect(drive(lever, speed, 2000)).toEqual([1, 0, -1]);
  });

  it('une fois atteint, le levier suit le train (arrêt forcé par le monde)', () => {
    const lever = new NotchLever();
    lever.aim(1);
    lever.step(0, 0);
    expect(lever.step(1, LEVER_TAP_MS)).toBeNull();
    expect(lever.shown(0)).toBe(0);
    expect(lever.step(0, 3 * LEVER_TAP_MS)).toBeNull();
  });

  it('un cran que le train refuse (recul interdit) : deux essais, puis le levier revient', () => {
    const lever = new NotchLever();
    const speed = new SpeedController();
    speed.allowReverse(false);
    lever.aim(-1);
    expect(drive(lever, speed, 3000)).toEqual([]);
    expect(lever.shown(0)).toBe(0);
  });

  it('viser à nouveau redonne deux essais', () => {
    const lever = new NotchLever();
    lever.aim(-1);
    expect(lever.step(0, 0)).toBe('T_BRAKE');
    expect(lever.step(0, LEVER_TAP_MS)).toBe('T_BRAKE');
    lever.aim(-1);
    expect(lever.step(0, 2 * LEVER_TAP_MS)).toBe('T_BRAKE');
  });

  it('lâché (manette, dépôt) : il oublie le cran visé', () => {
    const lever = new NotchLever();
    lever.aim(3);
    lever.release();
    expect(lever.shown(0)).toBe(0);
    expect(lever.step(0, 0)).toBeNull();
  });

  it('se souvient d’avoir été touché (la main d’aide se retire)', () => {
    const lever = new NotchLever();
    expect(lever.used).toBe(false);
    lever.aim(1);
    expect(lever.used).toBe(true);
  });
});

describe('LeverHand : la main 👆 montre le levier au premier départ au doigt', () => {
  it('apparaît quand l’enfant part au doigt, se retire après 12 s, une fois par partie', () => {
    const hand = new LeverHand();
    expect(hand.update(true, false, false, 0)).toBe(false);
    expect(hand.update(true, true, false, 1000)).toBe(true);
    expect(hand.update(true, true, false, 1000 + HAND_MS - 1)).toBe(true);
    expect(hand.update(true, true, false, 1000 + HAND_MS)).toBe(false);
    // De retour du dépôt, nouveau départ : plus de main.
    expect(hand.update(true, false, false, 99_000)).toBe(false);
    expect(hand.update(true, true, false, 99_100)).toBe(false);
  });

  it('conduite automatique (le train part tout seul au lancement) : pas de main', () => {
    const hand = new LeverHand();
    expect(hand.update(true, true, false, 0)).toBe(false);
    expect(hand.update(true, true, false, 100)).toBe(false);
  });

  it('se retire dès que le levier est touché ; jamais à la manette', () => {
    const hand = new LeverHand();
    expect(hand.update(false, false, false, 0)).toBe(false);
    expect(hand.update(true, true, false, 100)).toBe(true);
    expect(hand.update(false, true, false, 200)).toBe(false);
    expect(hand.update(true, true, true, 300)).toBe(false);
  });
});

describe('nearestNotch : le cran sous le doigt', () => {
  const centers: readonly { notch: Notch; y: number }[] = [
    { notch: 3, y: 100 },
    { notch: 2, y: 180 },
    { notch: 1, y: 260 },
    { notch: 0, y: 340 },
    { notch: -1, y: 430 },
  ];

  it('le cran dont le centre est le plus proche, même hors du levier', () => {
    expect(nearestNotch(175, centers)).toBe(2);
    expect(nearestNotch(0, centers)).toBe(3);
    expect(nearestNotch(380, centers)).toBe(0);
    expect(nearestNotch(900, centers)).toBe(-1);
  });
});
