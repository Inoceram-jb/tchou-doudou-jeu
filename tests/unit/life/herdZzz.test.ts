import { describe, expect, it } from 'vitest';
import { AgentCrowd, MAX_AGENTS } from '../../../src/life/AgentCrowd';
import { sleepingHerds, type ZzzSpot } from '../../../src/life/herdZzz';
import type { AgentSpawn } from '../../../src/life/population';

const spot = (): ZzzSpot => ({ x: 0, y: 0, z: 0 });
const out = Array.from({ length: MAX_AGENTS }, spot);

/** Un pré : deux troupeaux (vaches, moutons), un cerf seul, des poules, un hibou perché. */
const meadow = (x0: number): AgentSpawn[] => [
  { kind: 'cow', x: x0, z: 0, seed: 1, herd: 0 },
  { kind: 'cow', x: x0 + 2, z: 2, seed: 2, herd: 0 },
  { kind: 'cow', x: x0 + 4, z: -2, seed: 3, herd: 0 },
  { kind: 'sheep', x: x0 + 40, z: 10, seed: 4, herd: 1 },
  { kind: 'sheep', x: x0 + 42, z: 10, seed: 5, herd: 1 },
  { kind: 'deer', x: x0 + 80, z: -30, seed: 6, herd: 2 },
  { kind: 'chicken', x: x0 + 120, z: 0, seed: 7, herd: 3 },
  { kind: 'chicken', x: x0 + 121, z: 1, seed: 8, herd: 3 },
  { kind: 'owl', x: x0 + 160, z: 0, y: 5, seed: 9, herd: 4 },
];

function crowdAt(night: boolean, ...batches: AgentSpawn[][]): AgentCrowd {
  const crowd = new AgentCrowd((x) => x / 100);
  batches.forEach((b, i) => crowd.add(`chunk${i}`, b));
  for (let i = 0; i < 120; i++) crowd.update(1 / 60, night);
  return crowd;
}

describe('« Zzz » des troupeaux endormis (V4)', () => {
  it('la nuit, un seul « Zzz » par troupeau couché, au-dessus du centre des bêtes', () => {
    const n = sleepingHerds(crowdAt(true, meadow(0)).agents(), out);
    expect(n).toBe(3);
    // Vaches : centre des trois bêtes (là où elles dorment), au-dessus du plus haut sol.
    expect(out[0]!.x).toBeCloseTo(2, 0);
    expect(out[0]!.z).toBeCloseTo(0, 0);
    expect(out[0]!.y).toBeGreaterThan(0.04 + 1);
    expect(out[1]!.x).toBeCloseTo(41, 0);
    // Une bête seule compte comme un troupeau.
    expect(out[2]!.x).toBeCloseTo(80, 0);
    expect(out[2]!.z).toBeCloseTo(-30, 0);
  });

  it('rien sur le hibou (il veille) ni sur les poules (rentrées au poulailler)', () => {
    const owlsAndHens = meadow(0).filter((s) => s.kind === 'owl' || s.kind === 'chicken');
    expect(sleepingHerds(crowdAt(true, owlsAndHens).agents(), out)).toBe(0);
  });

  it('le jour, aucun « Zzz »', () => {
    expect(sleepingHerds(crowdAt(false, meadow(0)).agents(), out)).toBe(0);
  });

  it('deux chunks voisins ont chacun leur troupeau n° 0 : deux « Zzz », pas un', () => {
    const cows = (x0: number) => meadow(x0).slice(0, 3);
    const n = sleepingHerds(crowdAt(true, cows(0), cows(500)).agents(), out);
    expect(n).toBe(2);
    expect(out[1]!.x).toBeCloseTo(502, 0);
  });

  it('sans indice de troupeau, un lot est un seul troupeau', () => {
    const lot = meadow(0)
      .slice(0, 5)
      .map(({ kind, x, z, seed }) => ({ kind, x, z, seed }));
    expect(sleepingHerds(crowdAt(true, lot).agents(), out)).toBe(1);
  });
});
