import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import {
  CYCLE_SECONDS,
  DayNightCycle,
  FAST_FORWARD_SECONDS,
  PHASE_SECONDS,
  type SkyState,
} from '../../../src/sky/DayNightCycle';

/** Luminance perçue (sRGB) d'une couleur Three (stockée en linéaire). */
function luma(c: Color): number {
  const s = c.clone().convertLinearToSRGB();
  return 0.2126 * s.r + 0.7152 * s.g + 0.0722 * s.b;
}

/** Éclairage de la scène : ciel (hémisphère) + soleil/lune. */
const lighting = (s: SkyState) =>
  s.hemiIntensity * luma(s.hemiSky) + s.sunIntensity * luma(s.sunColor);

function run(cycle: DayNightCycle, seconds: number, step = 0.5): void {
  for (let t = 0; t < seconds; t += step) cycle.update(step);
}

describe('Cycle jour/nuit (GDD §6.4) : 6 / 1,5 / 2 / 0,5 min', () => {
  it('dure 10 minutes, la partie commence le matin', () => {
    expect(CYCLE_SECONDS).toBe(600);
    expect(PHASE_SECONDS).toEqual({ day: 360, dusk: 90, night: 120, dawn: 30 });
    const cycle = new DayNightCycle();
    expect(cycle.phase).toBe('day');
    expect(cycle.nightness).toBe(0);
  });

  it('enchaîne jour → crépuscule → nuit → aube → jour', () => {
    const cycle = new DayNightCycle();
    const phases: string[] = [cycle.phase];
    for (let t = 0; t < CYCLE_SECONDS + 10; t += 1) {
      cycle.update(1);
      if (phases.at(-1) !== cycle.phase) phases.push(cycle.phase);
    }
    expect(phases).toEqual(['day', 'dusk', 'night', 'dawn', 'day']);
  });

  it('la nuit est franche au milieu de la nuit, et nulle en plein jour', () => {
    const cycle = new DayNightCycle();
    run(cycle, 360 + 90 + 60);
    expect(cycle.phase).toBe('night');
    expect(cycle.nightness).toBeGreaterThan(0.95);
    expect(cycle.lightsOn).toBe(true);
  });

  it('la nuit n’est jamais sombre : ciel bleu nuit lumineux, éclairage suffisant', () => {
    const cycle = new DayNightCycle();
    const biomeSky = new Color('#A8DCF7');
    const day = cycle.sky(biomeSky);
    const dayLight = lighting(day);
    let minSky = Infinity;
    let minLight = Infinity;
    for (let t = 0; t < CYCLE_SECONDS; t += 5) {
      cycle.update(5);
      const s = cycle.sky(biomeSky);
      minSky = Math.min(minSky, luma(s.sky));
      minLight = Math.min(minLight, lighting(s));
    }
    expect(minSky).toBeGreaterThan(0.25);
    expect(minLight).toBeGreaterThan(dayLight * 0.4);
  });

  it('les couleurs changent en douceur (pas de saut d’une seconde à l’autre)', () => {
    const cycle = new DayNightCycle();
    const sky = new Color('#A8DCF7');
    let previous = cycle.sky(sky).sky.clone();
    for (let t = 0; t < CYCLE_SECONDS; t += 1) {
      cycle.update(1);
      const next = cycle.sky(sky).sky;
      const jump =
        Math.abs(next.r - previous.r) +
        Math.abs(next.g - previous.g) +
        Math.abs(next.b - previous.b);
      expect(jump).toBeLessThan(0.05);
      previous = next.clone();
    }
  });

  it('étoiles et lune la nuit, soleil le jour', () => {
    const cycle = new DayNightCycle();
    const sky = new Color('#A8DCF7');
    expect(cycle.sky(sky).stars).toBe(0);
    run(cycle, 360 + 90 + 60);
    const night = cycle.sky(sky);
    expect(night.stars).toBeGreaterThan(0.9);
    expect(night.moon).toBeGreaterThan(0.9);
    expect(night.windows).toBeGreaterThan(0.9);
  });

  it('le Soleil et la Lune ne restent ensemble que quelques secondes (0.8.1)', () => {
    const cycle = new DayNightCycle();
    const sky = new Color('#A8DCF7');
    const step = 0.25;
    const together = { dusk: 0, dawn: 0 };
    for (let t = 0; t < CYCLE_SECONDS; t += step) {
      cycle.setTime(t);
      const { moon } = cycle.sky(sky);
      // Ensemble : chacun se voit (le Soleil est à 1 − moon, la Lune à moon).
      if (moon > 0.1 && moon < 0.9) together[t < 500 ? 'dusk' : 'dawn'] += step;
      if (t < 380) expect(moon, `t = ${t}`).toBe(0); // le jour et le début du coucher : le Soleil
      if (t >= 450 && t <= 560) expect(moon, `t = ${t}`).toBe(1); // la nuit : la Lune
    }
    expect(together.dusk).toBeGreaterThan(5); // un fondu, pas un saut
    expect(together.dusk).toBeLessThanOrEqual(15);
    expect(together.dawn).toBeGreaterThan(5);
    expect(together.dawn).toBeLessThanOrEqual(15);
  });
});

describe('Modes (menu parent, copilote)', () => {
  it('« toujours jour » : le temps ne bouge plus et reste en plein jour', () => {
    const cycle = new DayNightCycle();
    cycle.mode = 'day';
    run(cycle, 2000, 5);
    expect(cycle.phase).toBe('day');
    expect(cycle.nightness).toBe(0);
  });

  it('« toujours nuit » : pleine nuit figée, aucune nuit comptée, ni avance ni averse', () => {
    const cycle = new DayNightCycle();
    let nights = 0;
    cycle.onNightComplete = () => nights++;
    cycle.mode = 'night';
    expect(cycle.time).toBe(495);
    run(cycle, 2000, 5);
    expect(cycle.time).toBe(495);
    expect(cycle.nightness).toBe(1);
    expect(nights).toBe(0);
    expect(cycle.advanceTarget).toBeNull();
    expect(cycle.fastForward()).toBe(false);
    expect(cycle.daylightLeft).toBe(0);
    cycle.settle(20);
    run(cycle, 30, 1);
    expect(cycle.time).toBe(495);
    cycle.wake();
    expect(cycle.time).toBe(495);
    run(cycle, 100, 5);
    expect(cycle.time).toBe(495);
  });

  it('« avancer l’heure » : du jour, on arrive à la nuit en 10 s, puis le cycle reprend', () => {
    const cycle = new DayNightCycle();
    cycle.fastForward();
    run(cycle, FAST_FORWARD_SECONDS - 0.5, 0.25);
    expect(cycle.phase).not.toBe('night');
    run(cycle, 1, 0.25);
    expect(cycle.phase).toBe('night');
    const t = cycle.time;
    run(cycle, 10, 0.25);
    expect(cycle.time - t).toBeCloseTo(10, 0);
  });

  it('« avancer l’heure » la nuit : on arrive au matin', () => {
    const cycle = new DayNightCycle();
    run(cycle, 360 + 90 + 10);
    cycle.fastForward();
    run(cycle, FAST_FORWARD_SECONDS + 0.5, 0.25);
    expect(cycle.phase).toBe('day');
  });
});

describe('Nuit complète vécue (surprise « feux d’artifice », GDD §12)', () => {
  it('signale une nuit complète quand l’aube arrive après toute la nuit', () => {
    const cycle = new DayNightCycle();
    let nights = 0;
    cycle.onNightComplete = () => nights++;
    run(cycle, CYCLE_SECONDS);
    expect(nights).toBe(1);
  });

  it('une nuit sautée avec « avancer l’heure » ne compte pas', () => {
    const cycle = new DayNightCycle();
    let nights = 0;
    cycle.onNightComplete = () => nights++;
    run(cycle, 360 + 90 + 10);
    cycle.fastForward();
    run(cycle, 20, 0.25);
    expect(nights).toBe(0);
  });
});

describe('« Avancer l’heure » du copilote (GDD §11, touche Y)', () => {
  it('signale si l’heure avance vraiment (refusé pendant une avance ou en « toujours jour »)', () => {
    const cycle = new DayNightCycle();
    expect(cycle.fastForwarding).toBe(false);
    expect(cycle.fastForward()).toBe(true);
    expect(cycle.fastForwarding).toBe(true);
    expect(cycle.fastForward()).toBe(false);
    cycle.update(FAST_FORWARD_SECONDS);
    expect(cycle.fastForwarding).toBe(false);
    cycle.mode = 'day';
    expect(cycle.fastForward()).toBe(false);
  });

  it('dit ce qu’il ferait : vers la nuit, vers le matin, ou rien (menu parent)', () => {
    const cycle = new DayNightCycle();
    expect(cycle.advanceTarget).toBe('night');
    cycle.setTime(500);
    expect(cycle.advanceTarget).toBe('morning');
    cycle.fastForward();
    expect(cycle.advanceTarget).toBeNull();
    cycle.update(FAST_FORWARD_SECONDS);
    expect(cycle.advanceTarget).toBe('night');
    cycle.mode = 'day';
    expect(cycle.advanceTarget).toBeNull();
    cycle.mode = 'cycle';
    cycle.settle(20);
    expect(cycle.advanceTarget).toBeNull();
    expect(cycle.fastForward()).toBe(false);
  });

  it('le ciel change tout de suite : les plages où il ne bouge pas sont sautées', () => {
    const sky = new Color('#A8DCF7');
    for (const start of [100, 319, 200]) {
      const cycle = new DayNightCycle();
      cycle.setTime(start);
      const before = cycle.sky(sky).tintAmount;
      expect(cycle.fastForward()).toBe(true);
      run(cycle, 2, 1 / 60);
      expect(cycle.sky(sky).tintAmount - before, `de jour, à ${start} s`).toBeGreaterThan(0.1);
    }
    const night = new DayNightCycle();
    night.setTime(470);
    const before = night.sky(sky).tintAmount;
    night.fastForward();
    run(night, 2, 1 / 60);
    expect(before - night.sky(sky).tintAmount, 'de nuit').toBeGreaterThan(0.05);
  });

  it('même accéléré, le ciel glisse sans saut, et tout est fini en 10 s', () => {
    const sky = new Color('#A8DCF7');
    const cycle = new DayNightCycle();
    let previous = cycle.sky(sky).sky.clone();
    cycle.fastForward();
    for (let t = 0; t < FAST_FORWARD_SECONDS; t += 1 / 30) {
      cycle.update(1 / 30);
      const next = cycle.sky(sky).sky;
      const jump =
        Math.abs(next.r - previous.r) +
        Math.abs(next.g - previous.g) +
        Math.abs(next.b - previous.b);
      expect(jump).toBeLessThan(0.05);
      previous = next.clone();
    }
    cycle.update(1 / 30);
    expect(cycle.fastForwarding).toBe(false);
    expect(cycle.phase).toBe('night');
  });

  it('d’un seul coup (dépôt, monde en pause) : on y est', () => {
    const cycle = new DayNightCycle();
    cycle.fastForward();
    cycle.update(FAST_FORWARD_SECONDS);
    expect(cycle.phase).toBe('night');
    expect(cycle.advanceTarget).toBe('morning');
  });
});

describe('Fin de session (GDD §10.3) : le ciel passe au crépuscule en 20 s et y reste', () => {
  it('de jour : crépuscule en 20 s, puis l’heure ne bouge plus', async () => {
    const { DayNightCycle } = await import('../../../src/sky/DayNightCycle');
    const cycle = new DayNightCycle();
    cycle.setTime(100);
    cycle.settle(20);
    for (let i = 0; i < 10; i++) cycle.update(1);
    expect(cycle.phase).toBe('day');
    for (let i = 0; i < 10; i++) cycle.update(1);
    expect(cycle.phase).toBe('dusk');
    const t = cycle.time;
    for (let i = 0; i < 300; i++) cycle.update(1);
    expect(cycle.time).toBe(t);
  });

  it('même en « toujours jour » ; la nuit, on reste où l’on est', async () => {
    const { DayNightCycle } = await import('../../../src/sky/DayNightCycle');
    const day = new DayNightCycle();
    day.mode = 'day';
    day.settle(20);
    for (let i = 0; i < 25; i++) day.update(1);
    expect(day.phase).toBe('dusk');
    const night = new DayNightCycle();
    night.setTime(500);
    night.settle(20);
    for (let i = 0; i < 100; i++) night.update(1);
    expect(night.time).toBe(500);
  });

  it('nouvelle session : retour au matin, le cycle repart', async () => {
    const { DayNightCycle } = await import('../../../src/sky/DayNightCycle');
    const cycle = new DayNightCycle();
    cycle.settle(20);
    for (let i = 0; i < 25; i++) cycle.update(1);
    cycle.wake();
    expect(cycle.phase).toBe('day');
    const t = cycle.time;
    cycle.update(1);
    expect(cycle.time).toBeCloseTo(t + 1);
  });
});
