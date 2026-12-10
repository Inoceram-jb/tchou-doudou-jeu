import { describe, expect, it } from 'vitest';
import {
  MILESTONE_CLEARANCE,
  MILESTONE_SPACING,
  Milestones,
  type Milestone,
} from '../../../src/edu/Milestones';

/** Un chemin : segments de 16 m, avec une pièce spéciale de 40 m tous les 7 segments. */
function feed(m: Milestones, until: number): Milestone[] {
  const out: Milestone[] = [];
  let s = 0;
  for (let i = 0; s < until; i++) {
    const feature = i % 7 === 6;
    const length = feature ? 40 : 16;
    out.push(...m.addSegment({ length, ...(feature ? { feature: 'tunnel' } : {}) }, s));
    s += length;
  }
  return out;
}

describe('Bornes de 1 à 10 au bord de la voie (GDD §10.2)', () => {
  it('en séquence 1 → 10 puis on recommence, régulièrement espacées', () => {
    const m = new Milestones(100);
    const placed = feed(m, 6000);
    expect(placed.slice(0, 12).map((p) => p.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2]);
    expect(placed[0]!.s).toBeGreaterThanOrEqual(100);
    for (let i = 1; i < placed.length; i++) {
      const gap = placed[i]!.s - placed[i - 1]!.s;
      expect(gap).toBeGreaterThanOrEqual(MILESTONE_SPACING - 1e-6);
      expect(gap).toBeLessThan(MILESTONE_SPACING + 40 + 2 * MILESTONE_CLEARANCE + 1);
    }
  });

  it('jamais sur une pièce spéciale ni tout près (tunnel, pont, gare…)', () => {
    const m = new Milestones(0);
    const placed = feed(m, 6000);
    for (const p of placed) {
      // Pièces de 40 m qui commencent tous les 6 × 16 + 40 = 136 m, à 96 m.
      const k = Math.floor(p.s / 136);
      const a = k * 136 + 96;
      const b = a + 40;
      expect(p.s < a - MILESTONE_CLEARANCE + 1e-9 || p.s > b + MILESTONE_CLEARANCE - 1e-9).toBe(
        true,
      );
    }
  });

  it('ni près de la pointe d’un aiguillage', () => {
    const m = new Milestones(0);
    m.addSegment({ length: 300 }, 0);
    m.block(300, 340);
    const placed = [...m.addSegment({ length: 300 }, 300)];
    for (const p of placed) expect(p.s < 300 - MILESTONE_CLEARANCE || p.s > 340).toBe(true);
  });

  it('annoncée une fois, quand l’avant de la loco la dépasse', () => {
    const m = new Milestones(100);
    feed(m, 1500);
    expect(m.passed(90)).toEqual([]);
    const first = m.passed(m.live[0]!.s + 0.5);
    expect(first.map((p) => p.n)).toEqual([1]);
    expect(m.passed(m.live[0]!.s + 3)).toEqual([]);
  });

  it('les bornes laissées loin derrière sont retirées', () => {
    const m = new Milestones(100);
    feed(m, 3000);
    const before = m.live.length;
    const removed = m.prune(1500);
    expect(removed.length).toBeGreaterThan(0);
    expect(m.live.length).toBe(before - removed.length);
    expect(m.live.every((p) => p.s >= 1500)).toBe(true);
  });

  it('voie coupée (fin de session) : les bornes au-delà partent, la suite reprend leur compte', () => {
    const m = new Milestones(100);
    for (let s = 0; s < 1000; s += 16) m.addSegment({ length: 16 }, s);
    const cut = 500;
    const kept = m.live.filter((p) => p.s <= cut);
    const removed = m.cutAfter(cut);
    expect(removed.length).toBeGreaterThan(0);
    expect(removed.every((p) => p.s > cut)).toBe(true);
    expect(m.live).toEqual(kept);
    // La voie repart de la coupe : les mêmes chiffres, dans l'ordre.
    const again: Milestone[] = [];
    for (let s = cut; s < 1000; s += 16) again.push(...m.addSegment({ length: 16 }, s));
    expect(again[0]!.n).toBe(removed[0]!.n);
    expect(again[0]!.s).toBeGreaterThan(cut);
  });
});
