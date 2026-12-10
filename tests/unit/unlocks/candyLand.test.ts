// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { RareBiomeOffer } from '../../../src/track/junctionDraw';
import { Surprises, type SurprisesHost } from '../../../src/unlocks/Surprises';
import type { SurpriseId } from '../../../src/unlocks/UnlockRules';
import type { BiomeId } from '../../../src/world/biomeIds';
import { openRareBiomes, RARE_BANDS } from '../../../src/world/biomes';

/**
 * Le déblocage de Bonbons (addendum 0.4, jalon E), par la vraie chaîne : la sauvegarde, les
 * surprises, et le tirage des biomes rares aux aiguillages.
 */
function play(seen: BiomeId[], unlocked: string[] = [], forced: SurpriseId[] = []) {
  const offer = new RareBiomeOffer(RARE_BANDS);
  const progress = { stations: 0, nights: 0, whistles: 0, biomesSeen: seen, unlocked };
  const shown: SurpriseId[] = [];
  const host = {
    save: {
      data: { progress },
      album: { nameComplete: false, restComplete: false },
      rainbowChoice: false,
      persistUnlocked: (ids: readonly string[]) => unlocked.push(...ids),
      biomeEntered: (id: BiomeId) => {
        if (!seen.includes(id)) seen.push(id);
      },
    },
    world: {
      biome: seen.at(-1) ?? 'countryside',
      celebrate: () => {},
      surprises: {
        setCityFireworks: () => {},
        setRainbowTrack: () => {},
        setRareBiomes: (ids: readonly BiomeId[]) => offer.set(ids),
      },
    },
    audio: { playEdu: () => {} },
    say: () => {},
  } as unknown as SurprisesHost;
  const root = document.createElement('div');
  const surprises = new Surprises(root, host, forced);
  const card = () => root.querySelector<HTMLElement>('[data-testid="surprise-card"]');
  return {
    offer,
    shown,
    /** `seconds` de trajet sur la voie, la voix libre. */
    ride(seconds: number): void {
      for (let t = 0; t < seconds; t += 0.5) {
        surprises.update(0.5, true, true, true);
        const id = card()?.dataset.surprise as SurpriseId | undefined;
        if (id && !shown.includes(id)) shown.push(id);
      }
    },
  };
}

/** Biome de la branche nouvelle de l'aiguillage `id`, tirage `roll`, depuis la mer. */
const branch = (offer: RareBiomeOffer<BiomeId>, id: number, roll: number): BiomeId =>
  offer.pick(id, roll, 'sea', 'countryside');

describe('Bonbons, la surprise candyLand', () => {
  it('fermé tant que la surprise manque ; ouvert avec elle', () => {
    expect(openRareBiomes(() => false)).toEqual(['desert', 'sea']);
    expect(openRareBiomes((id) => id === 'candyLand')).toEqual(['desert', 'sea', 'candy']);
  });

  it('jamais proposé avant d’avoir vu la mer et le désert, quel que soit le tirage', () => {
    const g = play(['countryside', 'sea']);
    g.ride(10);
    for (let id = 1; id < 400; id++) {
      expect(branch(g.offer, id, (id % 100) / 100)).not.toBe('candy');
    }
    expect(g.shown).toEqual([]);
  });

  it('mer et désert vus : la carte, puis Bonbons à coup sûr au prochain aiguillage', () => {
    const g = play(['countryside', 'desert', 'sea']);
    g.ride(6);
    expect(g.shown).toEqual(['candyLand']);
    // Tirage hors de toute bande : sans le coup sûr, ce serait le biome habituel.
    expect(branch(g.offer, 5, 0.99)).toBe('candy');
    expect(branch(g.offer, 6, 0.99)).toBe('countryside');
  });

  it('débloqué lors d’une session précédente : rareté normale, sans coup sûr ni carte', () => {
    const g = play(['countryside', 'desert', 'sea'], ['candyLand']);
    g.ride(6);
    expect(g.shown).toEqual([]);
    expect(branch(g.offer, 5, 0.99)).toBe('countryside');
    // Sa bande, après celles du désert et de la mer.
    expect(branch(g.offer, 5, 0.15 + 0.1 + 0.05)).toBe('candy');
  });

  it('`?unlock=candyLand` : la carte et le coup sûr, sans rien sauvegarder', () => {
    const g = play(['countryside'], [], ['candyLand']);
    g.ride(6);
    expect(g.shown).toEqual(['candyLand']);
    expect(branch(g.offer, 3, 0.99)).toBe('candy');
  });
});
