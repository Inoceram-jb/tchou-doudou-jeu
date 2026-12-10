import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  DIVE_DEPTH,
  DolphinPod,
  FIN_TOP,
  JUMP_HEIGHT,
  JUMP_SECONDS,
  leapSeconds,
  SWIM_DEPTH,
} from '../../../src/life/dolphins';

const STEP = 1 / 60;

interface Frame {
  height: number[];
  side: number[];
  across: number[];
}

/** État de chaque dauphin, pas après pas, pendant `seconds`. */
function run(pod: DolphinPod, seconds: number): Frame[] {
  const out: Frame[] = [];
  for (let t = 0; t < seconds; t += STEP) {
    pod.update(STEP);
    out.push({
      height: pod.dolphins.map((d) => d.height),
      side: pod.dolphins.map((d) => d.side),
      across: pod.dolphins.map((d) => d.across),
    });
  }
  return out;
}

const highest = (frames: Frame[], i: number): number =>
  Math.max(...frames.map((f) => f.height[i] ?? -Infinity));

describe('Les dauphins et les îles (retour de test, 0.4 D) : ils ne sautent que sur l’eau profonde', () => {
  it('loin de l’eau profonde, un dauphin ne saute pas : il plonge, aileron compris, et ressort après', () => {
    expect(DIVE_DEPTH + FIN_TOP).toBeLessThan(0);
    expect(SWIM_DEPTH + FIN_TOP).toBeGreaterThan(0); // en nageant, l'aileron dépasse
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      const shallow = pod.dolphins[1]!;
      shallow.deep = false;
      const ashore = run(pod, 8);
      expect(highest(ashore, 1), `graine ${seed}`).toBeLessThanOrEqual(SWIM_DEPTH);
      expect(ashore.at(-1)!.height[1]).toBe(DIVE_DEPTH);
      expect(highest(ashore, 0)).toBeGreaterThan(1); // les autres sautent
      shallow.deep = true;
      expect(highest(run(pod, 8), 1), `graine ${seed}`).toBeGreaterThan(1);
    }
  });

  it('le banc arrive caché ; sur l’eau profonde, il remonte nager avant son premier saut', () => {
    const pod = new DolphinPod(createRng(2));
    pod.dolphins[0]!.deep = false;
    expect(pod.dolphins.every((d) => d.height === DIVE_DEPTH)).toBe(true);
    const frames = run(pod, 0.5);
    expect(frames.at(-1)!.height).toEqual(
      pod.dolphins.map((_, i) => (i === 0 ? DIVE_DEPTH : SWIM_DEPTH)),
    );
    expect(pod.jumps).toBe(0);
  });

  it('au sifflet, celui qui est loin de l’eau profonde reste caché, et le banc peut ressiffler', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      pod.dolphins[0]!.deep = false;
      run(pod, 1.7);
      expect(pod.whistle()).toBe(true);
      const cheer = run(pod, 1.2);
      expect(highest(cheer, 0), `graine ${seed}`).toBeLessThanOrEqual(SWIM_DEPTH);
      expect(highest(cheer, 1), `graine ${seed}`).toBeGreaterThan(0.5);
      expect(pod.leaps).toBe(0); // sauter pour le sifflet n'est pas traverser
      run(pod, 3);
      expect(pod.whistle(), `graine ${seed}`).toBe(true);
    }
  });

  it('il s’en va en plongeant : plus aucun saut, puis tout le banc est caché', () => {
    const pod = new DolphinPod(createRng(4));
    run(pod, 2);
    expect(pod.hidden).toBe(false);
    pod.leave();
    run(pod, JUMP_SECONDS + 1);
    expect(pod.hidden).toBe(true);
    const jumps = pod.jumps;
    const after = run(pod, 5);
    expect(pod.jumps).toBe(jumps);
    for (const f of after) for (const h of f.height) expect(h).toBe(DIVE_DEPTH);
    expect(pod.whistle()).toBe(false);
    expect(pod.cross(4, () => true)).toBe(false);
  });
});

describe('La traversée du pont (0.4 D)', () => {
  it('le saut par-dessus le pont dure plus longtemps qu’un saut ordinaire, à la mesure de sa hauteur', () => {
    expect(leapSeconds(JUMP_HEIGHT)).toBeCloseTo(JUMP_SECONDS, 5);
    expect(leapSeconds(4)).toBeGreaterThan(JUMP_SECONDS);
    expect(leapSeconds(4)).toBeLessThan(2);
  });

  it('du chef de file au dernier, chacun saute par-dessus le pont et passe de l’autre côté', () => {
    const apex = 4;
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      run(pod, 0.3);
      expect(pod.cross(apex, () => true)).toBe(true);
      const frames = run(pod, 6);
      const n = pod.dolphins.length;
      const starts = pod.dolphins.map((_, i) => frames.findIndex((f) => (f.across[i] ?? 0) > 0));
      for (let i = 0; i < n; i++) {
        expect(starts[i], `graine ${seed}, dauphin ${i}`).toBeGreaterThanOrEqual(0);
        if (i > 0) expect(starts[i]!).toBeGreaterThan(starts[i - 1]!);
        expect(frames.at(-1)!.side[i]).toBe(-1);
        // Au-dessus de la voie (à mi-traversée), il est au plus haut.
        const mid = frames.reduce((best, f) =>
          Math.abs((f.across[i] ?? 0) - 0.5) < Math.abs((best.across[i] ?? 0) - 0.5) ? f : best,
        );
        expect(mid.height[i]!, `graine ${seed}, dauphin ${i}`).toBeGreaterThan(apex - 0.05);
        expect(highest(frames, i)).toBeLessThanOrEqual(apex + 1e-9);
      }
      expect(pod.leaps).toBe(n);
      // Puis la vague reprend, de ce côté-ci.
      const after = run(pod, 8);
      expect(pod.leaps).toBe(n);
      for (let i = 0; i < n; i++) {
        expect(highest(after, i), `graine ${seed}`).toBeGreaterThan(1);
        expect(after.every((f) => f.side[i] === -1 && f.across[i] === 0)).toBe(true);
      }
    }
  });

  it('celui qui ne peut pas encore sauter attend ; la traversée annulée, il reste de son côté', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const pod = new DolphinPod(createRng(seed));
      run(pod, 0.3);
      pod.cross(4, (i) => i !== 1);
      const waiting = run(pod, 5);
      expect(highest(waiting, 1), `graine ${seed}`).toBeLessThanOrEqual(SWIM_DEPTH);
      expect(waiting.at(-1)!.side).toEqual(pod.dolphins.map((_, i) => (i === 1 ? 1 : -1)));
      pod.cancelCross();
      const after = run(pod, 8);
      expect(highest(after, 1), `graine ${seed}`).toBeGreaterThan(1);
      expect(after.at(-1)!.side[1]).toBe(1);
      expect(pod.whistle()).toBe(true);
    }
  });

  it('pas de traversée pendant le saut du sifflet, ni de sifflet pendant la traversée', () => {
    const pod = new DolphinPod(createRng(3));
    run(pod, 1);
    expect(pod.whistle()).toBe(true);
    expect(pod.cross(4, () => true)).toBe(false);
    run(pod, 4);
    expect(pod.cross(4, () => true)).toBe(true);
    expect(pod.whistle()).toBe(false);
  });
});
