import { beforeEach, describe, expect, it } from 'vitest';
import {
  NO_LIMITS,
  NOTCH_SPEED,
  SpeedController,
  SpeedGovernor,
  type SpeedLimits,
} from '../../../src/train/SpeedController';

const STEP = 1 / 60;
let ctrl: SpeedController;
let now = 0;

function press(action: 'ACCELERATE' | 'BRAKE', phase: 'press' | 'repeat' = 'press'): boolean {
  now += 300; // au-delà des 250 ms entre deux crans
  return ctrl.handle(action, phase, now);
}

function run(seconds: number, limits: SpeedLimits = NO_LIMITS): void {
  for (let t = 0; t < seconds; t += STEP) ctrl.update(STEP, limits);
}

beforeEach(() => {
  ctrl = new SpeedController();
  now = 0;
});

describe('SpeedController — crans de vitesse (GDD §3.1)', () => {
  it('démarre à l’arrêt', () => {
    expect(ctrl.notch).toBe(0);
    expect(ctrl.speed).toBe(0);
  });

  it('vitesses indicatives : recul 3, lent 4, moyen 8, rapide 13 m/s', () => {
    expect(NOTCH_SPEED).toEqual({ [-1]: -3, 0: 0, 1: 4, 2: 8, 3: 13 });
  });

  it('A monte d’un cran jusqu’à RAPIDE, puis ne fait plus rien', () => {
    expect(press('ACCELERATE')).toBe(true);
    expect(ctrl.notch).toBe(1);
    press('ACCELERATE');
    press('ACCELERATE');
    expect(ctrl.notch).toBe(3);
    expect(press('ACCELERATE')).toBe(false);
    expect(ctrl.notch).toBe(3);
  });

  it('A maintenu (répétition) monte aussi', () => {
    press('ACCELERATE');
    press('ACCELERATE', 'repeat');
    expect(ctrl.notch).toBe(2);
  });

  it('B depuis l’arrêt passe en marche arrière, A revient à l’arrêt', () => {
    press('BRAKE');
    expect(ctrl.notch).toBe(-1);
    press('ACCELERATE');
    expect(ctrl.notch).toBe(0);
  });

  it('recul interdit (fin douce) : B s’arrête à ARRÊT, un train qui reculait repart au cran 1', () => {
    press('BRAKE');
    ctrl.allowReverse(false);
    expect(ctrl.notch).toBe(1);
    press('BRAKE');
    expect(press('BRAKE')).toBe(false);
    expect(ctrl.notch).toBe(0);
    ctrl.allowReverse(true);
    press('BRAKE');
    expect(ctrl.notch).toBe(-1);
  });

  it('B maintenu descend jusqu’à ARRÊT mais n’enclenche pas le recul', () => {
    press('ACCELERATE');
    press('ACCELERATE');
    press('BRAKE', 'repeat');
    press('BRAKE', 'repeat');
    expect(ctrl.notch).toBe(0);
    expect(press('BRAKE', 'repeat')).toBe(false);
    expect(ctrl.notch).toBe(0);
    press('BRAKE');
    expect(ctrl.notch).toBe(-1);
  });

  it('un changement de cran au plus toutes les 250 ms, toutes actions confondues', () => {
    expect(ctrl.handle('ACCELERATE', 'press', 1000)).toBe(true);
    expect(ctrl.handle('BRAKE', 'press', 1100)).toBe(false);
    expect(ctrl.notch).toBe(1);
    expect(ctrl.handle('BRAKE', 'press', 1250)).toBe(true);
    expect(ctrl.notch).toBe(0);
  });

  it('ignore les autres actions', () => {
    expect(ctrl.handle('WHISTLE', 'press', 1000)).toBe(false);
    expect(ctrl.notch).toBe(0);
  });

  describe('inertie', () => {
    it('jamais de saut brutal : moins de 1 m/s après un pas', () => {
      press('ACCELERATE');
      press('ACCELERATE');
      press('ACCELERATE');
      ctrl.update(STEP, NO_LIMITS);
      expect(ctrl.speed).toBeGreaterThan(0);
      expect(ctrl.speed).toBeLessThan(1);
    });

    it('la vitesse cible est atteinte en environ 1 s', () => {
      press('ACCELERATE');
      press('ACCELERATE');
      run(1);
      expect(ctrl.speed).toBeGreaterThan(0.95 * 8);
      run(2);
      expect(ctrl.speed).toBe(8);
    });

    it('le freinage est lui aussi progressif', () => {
      press('ACCELERATE');
      press('ACCELERATE');
      press('ACCELERATE');
      run(3);
      press('BRAKE');
      ctrl.update(STEP, NO_LIMITS);
      expect(ctrl.speed).toBeGreaterThan(12);
      run(3);
      expect(ctrl.speed).toBe(8);
    });
  });

  describe('conduite automatique (le train se range en gare)', () => {
    it('une vitesse imposée remplace le cran, sous les mêmes plafonds, puis le cran reprend', () => {
      ctrl.drive(-7);
      for (let i = 0; i < 120; i++) ctrl.update(STEP, NO_LIMITS);
      expect(ctrl.speed).toBeCloseTo(-7, 1);
      expect(ctrl.notch).toBe(0);
      for (let i = 0; i < 10; i++) ctrl.update(STEP, { forward: 0, backward: 2 });
      expect(ctrl.speed).toBeCloseTo(-2, 5);
      ctrl.drive(null);
      for (let i = 0; i < 120; i++) ctrl.update(STEP, NO_LIMITS);
      expect(ctrl.speed).toBe(0);
    });
  });

  describe('limites imposées par le monde (gouverneur)', () => {
    it('une limite est un plafond : respectée tout de suite, sans changer le cran', () => {
      press('ACCELERATE');
      press('ACCELERATE');
      press('ACCELERATE');
      run(3);
      ctrl.update(STEP, { forward: 5, backward: Infinity });
      expect(ctrl.speed).toBe(5);
      expect(ctrl.notch).toBe(3);
    });

    it('quand le plafond se lève, la vitesse remonte en douceur', () => {
      press('ACCELERATE');
      press('ACCELERATE');
      press('ACCELERATE');
      run(3, { forward: 5, backward: Infinity });
      ctrl.update(STEP, NO_LIMITS);
      expect(ctrl.speed).toBeLessThan(6);
      run(3);
      expect(ctrl.speed).toBe(13);
    });

    it('une limite arrière borne la marche arrière', () => {
      press('BRAKE');
      run(3, { forward: Infinity, backward: 1 });
      expect(ctrl.speed).toBe(-1);
    });

    it('le gouverneur garde la plus stricte des limites de chaque source', () => {
      const gov = new SpeedGovernor();
      expect(gov.limits).toEqual(NO_LIMITS);
      gov.set('heurtoir', { forward: Infinity, backward: 2 });
      gov.set('manette', { forward: 0, backward: 0 });
      expect(gov.limits).toEqual({ forward: 0, backward: 0 });
      gov.clear('manette');
      expect(gov.limits).toEqual({ forward: Infinity, backward: 2 });
    });
  });

  it('forceNotch() impose un cran (ex. ARRÊT au heurtoir)', () => {
    press('BRAKE');
    ctrl.forceNotch(0);
    expect(ctrl.notch).toBe(0);
  });
});
