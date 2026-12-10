import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  DOLPHINS_AHEAD,
  DolphinPod,
  JUMP_HEIGHT,
  JUMP_SECONDS,
  jumpArc,
  SWIM_DEPTH,
} from '../../../src/life/dolphins';
import { SpontaneousEvents, type EventContext } from '../../../src/life/SpontaneousEvents';

const STEP = 1 / 60;

/** Hauteurs de chaque dauphin, pas après pas, pendant `seconds`. */
function heights(pod: DolphinPod, seconds: number): number[][] {
  const out: number[][] = [];
  for (let t = 0; t < seconds; t += STEP) {
    pod.update(STEP);
    out.push(pod.dolphins.map((d) => d.height));
  }
  return out;
}

describe('Les dauphins (addendum 0.4, jalon D) : quand ils sautent', () => {
  it('un saut est un arc : il sort de l’eau, monte à ≈ 2 m, puis replonge le nez en bas', () => {
    expect(jumpArc(0).height).toBeCloseTo(SWIM_DEPTH, 5);
    expect(jumpArc(JUMP_SECONDS).height).toBeCloseTo(SWIM_DEPTH, 5);
    expect(SWIM_DEPTH).toBeLessThan(0);
    expect(jumpArc(JUMP_SECONDS / 2).height).toBeCloseTo(JUMP_HEIGHT, 5);
    expect(JUMP_HEIGHT).toBeGreaterThanOrEqual(1.8);
    expect(jumpArc(JUMP_SECONDS * 0.1).pitch).toBeGreaterThan(0.3); // nez en l'air
    expect(jumpArc(JUMP_SECONDS * 0.9).pitch).toBeLessThan(-0.3); // nez vers l'eau
  });

  it('le banc (3 à 5) saute à tour de rôle, en vague, et chacun ressort plusieurs fois', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      expect(pod.dolphins.length).toBeGreaterThanOrEqual(3);
      expect(pod.dolphins.length).toBeLessThanOrEqual(5);
      const frames = heights(pod, 12);
      const jumps = pod.dolphins.map((_, i) => {
        let n = 0;
        for (let f = 1; f < frames.length; f++) {
          if ((frames[f - 1]?.[i] ?? 0) <= 0 && (frames[f]?.[i] ?? 0) > 0) n++;
        }
        return n;
      });
      expect(Math.min(...jumps), `graine ${seed}`).toBeGreaterThanOrEqual(2);
      // Jamais tous en l'air en même temps sans le sifflet : une vague, pas un bloc.
      expect(frames.some((h) => h.every((y) => y > 0))).toBe(false);
    }
  });

  it('au sifflet, tout le banc saute aussitôt (celui qui est en l’air ressaute en retombant)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      heights(pod, 1.7);
      expect(pod.whistle()).toBe(true);
      // Pas deux fois de suite : il faut qu'ils aient tous fait leur saut.
      expect(pod.whistle()).toBe(false);
      const frames = heights(pod, 1.2);
      pod.dolphins.forEach((_, i) => {
        expect(Math.max(...frames.map((h) => h[i] ?? 0)), `graine ${seed}`).toBeGreaterThan(0.5);
      });
      // Ceux qui étaient sous l'eau sortent ensemble : au moins deux en l'air à la fois.
      expect(frames.some((h) => h.filter((y) => y > 0.5).length >= 2)).toBe(true);
      heights(pod, 3);
      expect(pod.whistle()).toBe(true);
    }
  });

  it('entre deux sauts, ils nagent sous l’eau (on ne voit que l’aileron)', () => {
    const pod = new DolphinPod(createRng(9));
    heights(pod, 0.5); // il arrive caché et remonte (dolphinCrossing.test)
    const frames = heights(pod, 8);
    for (const h of frames) for (const y of h) expect(y).toBeGreaterThanOrEqual(SWIM_DEPTH - 1e-9);
    expect(frames.some((h) => h.some((y) => y === SWIM_DEPTH))).toBe(true);
  });

  it('le banc ne vient que de jour, quand un pont de mer arrive devant le train', () => {
    const ctx = (seaBridgeAhead: number | null, night = false): EventContext => ({
      biome: 'sea',
      night,
      crossingAhead: null,
      seaBridgeAhead,
      speed: 8,
    });
    const tally = (c: EventContext): number => {
      let n = 0;
      for (let seed = 1; seed <= 200; seed++) {
        const events = new SpontaneousEvents(createRng(seed));
        if (events.update(120, c)?.type === 'dolphins') n++;
      }
      return n;
    };
    expect(tally(ctx(null))).toBe(0);
    expect(tally(ctx(DOLPHINS_AHEAD[1] + 50))).toBe(0);
    expect(tally(ctx(DOLPHINS_AHEAD[0] + 20, true))).toBe(0);
    // Le plus souvent possible en mer, de jour, devant un pont.
    expect(tally(ctx(DOLPHINS_AHEAD[0] + 20))).toBeGreaterThan(80);
  });
});
