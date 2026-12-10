import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AMBIENCE_LAYERS } from '../../../src/audio/ambience';
import { AGENT_KINDS, type AgentKind } from '../../../src/life/agentKinds';
import { EVENT_TYPES } from '../../../src/life/SpontaneousEvents';
import { DECOR_INFO, LANDMARKS } from '../../../src/models/decor';
import { STICKERS } from '../../../src/stickers/catalog';
import { BASE_BIOMES, BIOME_DEFS, RARE_BANDS } from '../../../src/world/biomes';
import { BIOMES } from '../../../src/world/biomeIds';

const exists = (path: string): boolean => existsSync(new URL(`../../../${path}`, import.meta.url));

/**
 * Un biome, un fichier (addendum 0.4 §4) : un biome oublié dans une table se tairait sans
 * prévenir ; chaque définition déclare donc tout ce que les systèmes lisent.
 */
describe('Chaque biome déclare tout (addendum 0.4, jalon A)', () => {
  it.each(BIOMES)('%s : décor, ambiance, musique, icône, autocollant, relief de voie', (id) => {
    const def = BIOME_DEFS[id];
    expect(def.decor.every((d) => DECOR_INFO[d.kind] !== undefined)).toBe(true);
    for (const levels of [def.ambience.day, def.ambience.night]) {
      const layers = Object.keys(levels);
      expect(layers.length).toBeGreaterThan(0);
      expect(layers.every((l) => (AMBIENCE_LAYERS as readonly string[]).includes(l))).toBe(true);
    }
    // Sa piste, ou en attendant sa piste de repli (addendum 0.4) : jamais le silence.
    const { fallback } = def.music;
    for (const night of [false, true]) {
      const own = night ? def.music.night : def.music.day;
      const borrowed = fallback && (night ? fallback.night : fallback.day);
      const track = exists(`public/audio/music/${own}.mp3`) ? own : borrowed;
      expect(track && exists(`public/audio/music/${track}.mp3`), own).toBe(true);
    }
    expect(def.icon.length).toBeGreaterThan(0);
    expect(STICKERS).toContain(def.sticker);
    expect(exists(`public/stickers/${def.sticker}.webp`), def.sticker).toBe(true);
    // Au-delà, le sol de repli (Environment) bougerait.
    expect(def.trackElevation).toBeLessThanOrEqual(8);
  });

  it.each(BIOMES)('%s : habitants', (id) => {
    const weights = Object.values(BIOME_DEFS[id].agents);
    expect(weights.length).toBeGreaterThan(0);
    expect(weights.every((w) => w > 0)).toBe(true);
  });

  it('chaque espèce vit dans au moins un biome', () => {
    for (const kind of AGENT_KINDS) {
      expect(
        BIOMES.some((id) => (BIOME_DEFS[id].agents[kind] ?? 0) > 0),
        kind,
      ).toBe(true);
    }
  });

  it('chaque lieu remarquable pousse dans au moins un biome (sinon, son autocollant est perdu)', () => {
    for (const landmark of LANDMARKS) {
      expect(
        BIOMES.some((id) => BIOME_DEFS[id].decor.some((d) => d.kind === landmark && d.weight > 0)),
        landmark,
      ).toBe(true);
    }
  });

  it('chaque événement spontané a lieu dans au moins un biome, et chaque biome en a', () => {
    for (const type of EVENT_TYPES) {
      expect(
        BIOMES.some((id) => (BIOME_DEFS[id].events[type] ?? 0) > 0),
        type,
      ).toBe(true);
    }
    for (const id of BIOMES)
      expect(Object.keys(BIOME_DEFS[id].events).length, id).toBeGreaterThan(0);
  });

  it.each(BIOMES)('%s : les animaux à compter y vivent', (id) => {
    const def = BIOME_DEFS[id];
    for (const animal of def.countAnimals) {
      expect(def.agents[animal as AgentKind] ?? 0, animal).toBeGreaterThan(0);
    }
  });

  it('météo : neige en montagne, pluie dans les trois autres biomes de base (comme en 0.3)', () => {
    expect(BASE_BIOMES.map((id) => BIOME_DEFS[id].precipitation)).toEqual([
      'rain',
      'rain',
      'snow',
      'rain',
    ]);
  });

  it('biomes de base : les 4 de la 0.3, dans l’ordre (liste figée du tirage habituel)', () => {
    expect(BASE_BIOMES).toEqual(['countryside', 'forest', 'mountain', 'city']);
  });

  it('biomes rares : chaque bande dans ]0, 1[, toutes ensemble sous 1', () => {
    expect(RARE_BANDS.every((b) => b.rarity > 0 && b.rarity < 1)).toBe(true);
    expect(RARE_BANDS.reduce((sum, b) => sum + b.rarity, 0)).toBeLessThan(1);
    expect(RARE_BANDS.length + BASE_BIOMES.length).toBe(BIOMES.length);
  });

  it('le Soleil brille plus fort au désert seulement (jalon B)', () => {
    for (const id of BIOMES) {
      expect(BIOME_DEFS[id].sunGlow, id).toBe(id === 'desert' ? 1 : 0);
    }
  });

  it('les icônes de destination se distinguent', () => {
    expect(new Set(BIOMES.map((id) => BIOME_DEFS[id].icon)).size).toBe(BIOMES.length);
  });
});
