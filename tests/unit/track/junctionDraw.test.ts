import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import {
  drawJunction,
  RareBiomeOffer,
  type JunctionDraw,
  type RareBand,
} from '../../../src/track/junctionDraw';
import { BASE_BIOMES } from '../../../src/world/biomes';
import type { BiomeId } from '../../../src/world/biomeIds';

/** Définitions de test (addendum 0.4, jalon A) : aucun id rare n'existe encore dans `BIOMES`. */
type TestBiome = BiomeId | 'desert' | 'sea' | 'candy';
const BANDS: readonly RareBand<TestBiome>[] = [
  { biome: 'desert', rarity: 0.15 },
  { biome: 'sea', rarity: 0.08 },
  { biome: 'candy', rarity: 0.15 },
];
const BASE: readonly TestBiome[] = BASE_BIOMES;
const RARE = ['desert', 'sea', 'candy'] as const;
type Rare = (typeof RARE)[number];

const offer = (ids: readonly TestBiome[]): RareBiomeOffer<TestBiome> => {
  const o = new RareBiomeOffer(BANDS);
  o.set(ids);
  return o;
};

describe('Biome de la branche nouvelle (addendum 0.4 §4, bandes fixes)', () => {
  const open = (): RareBiomeOffer<TestBiome> => offer(['desert', 'sea']);

  it('un tirage dans une bande propose ce biome rare ; hors bande, le biome de base habituel', () => {
    expect(open().pick(3, 0.1, 'forest', 'city')).toBe('desert');
    expect(open().pick(3, 0.2, 'forest', 'city')).toBe('sea');
    expect(open().pick(3, 0.5, 'forest', 'city')).toBe('city');
  });

  it('dans la bande du biome courant, ou d’un biome verrouillé : le biome de base habituel', () => {
    expect(open().pick(3, 0.1, 'desert', 'city')).toBe('city');
    expect(open().pick(3, 0.3, 'forest', 'city')).toBe('city');
    expect(offer(['desert', 'sea', 'candy']).pick(3, 0.3, 'forest', 'city')).toBe('candy');
  });

  it('l’aiguillage 0 n’est jamais rare', () => {
    expect(open().pick(0, 0.1, 'forest', 'city')).toBe('city');
  });

  it('débloquer Bonbons ne change aucun tirage du désert ni de la mer', () => {
    for (let roll = 0; roll < 1; roll += 0.001) {
      const before = open().pick(5, roll, 'countryside', 'forest');
      const after = offer(['desert', 'sea', 'candy']).pick(5, roll, 'countryside', 'forest');
      if (after !== 'candy') expect(after, String(roll)).toBe(before);
    }
  });

  it('coup sûr : le premier aiguillage après un déblocage propose le biome débloqué, une fois', () => {
    const o = open();
    o.set(['desert', 'sea', 'candy']);
    // L'aiguillage 0 n'est jamais rare : le coup sûr attend le suivant.
    expect(o.pick(0, 0.9, 'countryside', 'forest')).toBe('forest');
    expect(o.pick(1, 0.9, 'countryside', 'forest')).toBe('candy');
    expect(o.pick(2, 0.9, 'countryside', 'forest')).toBe('forest');
  });

  it('l’état chargé (premier appel) et les rappels identiques ne donnent aucun coup sûr', () => {
    const o = offer(['desert', 'sea', 'candy']);
    o.set(['desert', 'sea', 'candy']);
    expect(o.pick(4, 0.9, 'countryside', 'forest')).toBe('forest');
  });
});

describe('Tirages d’un aiguillage (addendum 0.4 §4)', () => {
  it('sans biome rare proposé, l’autre branche est un biome de base différent du courant', () => {
    const rng = createRng(3).fork('junctions');
    for (let id = 0; id < 50; id++) {
      const d = drawJunction(rng, id, 'mountain', BASE, offer([]));
      expect(BASE).toContain(d.other);
      expect(d.other).not.toBe('mountain');
    }
  });

  it('même graine ⇒ mêmes tirages, débloqués ou non (sous-flux à part pour la rareté)', () => {
    const rng = createRng(9).fork('junctions');
    for (let id = 1; id < 40; id++) {
      const plain = drawJunction(rng, id, 'city', BASE, offer([]));
      const rare = drawJunction(rng, id, 'city', BASE, offer(['desert', 'sea', 'candy']));
      expect({ ...rare, other: plain.other }).toEqual(plain);
      if (!(RARE as readonly string[]).includes(rare.other)) expect(rare.other).toBe(plain.other);
    }
  });
});

/** Une session de 14 aiguillages ; l'enfant prend la branche nouvelle une fois sur deux. */
function session(seed: number, offered: readonly TestBiome[], unlockAt = -1) {
  const rng = createRng(seed).fork('junctions');
  const child = createRng(seed).fork('child');
  const rare = offer(offered);
  const proposed: Record<Rare, number> = { desert: 0, sea: 0, candy: 0 };
  let current: TestBiome = 'countryside';
  let atZero = false;
  let afterUnlock: TestBiome | null = null;
  for (let id = 0; id < 14; id++) {
    if (id === unlockAt) rare.set([...offered, 'candy']);
    const d: JunctionDraw<TestBiome> = drawJunction(rng, id, current, BASE, rare);
    if (id === unlockAt) afterUnlock = d.other;
    if ((RARE as readonly TestBiome[]).includes(d.other)) {
      proposed[d.other as Rare]++;
      if (id === 0) atZero = true;
    }
    if (child.chance(0.5)) current = d.other;
  }
  return { proposed, atZero, afterUnlock };
}

describe('Monte-Carlo : 500 sessions de 14 aiguillages (addendum 0.4, jalon A)', () => {
  const SEEDS = 500;
  const mean = (offered: readonly TestBiome[]) => {
    const sum: Record<Rare, number> = { desert: 0, sea: 0, candy: 0 };
    let atZero = false;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const s = session(seed, offered);
      for (const id of RARE) sum[id] += s.proposed[id];
      atZero ||= s.atZero;
    }
    return { desert: sum.desert / SEEDS, sea: sum.sea / SEEDS, candy: sum.candy / SEEDS, atZero };
  };

  it('Bonbons verrouillé : désert ≈ 2, mer ≈ 1, Bonbons jamais ; rien à l’aiguillage 0', () => {
    const m = mean(['desert', 'sea']);
    expect(Math.abs(m.desert - 2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(m.sea - 1)).toBeLessThanOrEqual(0.3);
    expect(m.candy).toBe(0);
    expect(m.atZero).toBe(false);
  });

  it('Bonbons débloqué : ≈ 2, et le désert et la mer restent dans leur tolérance', () => {
    const m = mean(['desert', 'sea', 'candy']);
    expect(Math.abs(m.desert - 2)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(m.sea - 1)).toBeLessThanOrEqual(0.3);
    expect(Math.abs(m.candy - 2)).toBeLessThanOrEqual(0.5);
    expect(m.atZero).toBe(false);
  });

  it('coup sûr : débloqué en pleine session, le premier aiguillage suivant propose Bonbons', () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const unlockAt = 1 + (seed % 12);
      const s = session(seed, ['desert', 'sea'], unlockAt);
      // Le train n'est pas déjà en Bonbons : il vient de le débloquer.
      expect(s.afterUnlock, `graine ${seed}`).toBe('candy');
    }
  });
});
