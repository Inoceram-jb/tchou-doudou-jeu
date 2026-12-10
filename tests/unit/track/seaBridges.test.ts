import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import type { Side } from '../../../src/track/Junction';
import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import { BIOME_DEFS } from '../../../src/world/biomes';

/** Après la pointe, en mer, des ponts dès 110 m ; jamais dans les 108 m avant une pointe. */
const BRANCH_FREE = 110;
const BEFORE_POINTE = 108;

interface SeaDrive {
  /** Voie suivie, dans l'ordre. */
  readonly path: Segment[];
  /** Branches prévisualisées (les deux côtés), avec l'abscisse de leur pointe. */
  readonly branches: { readonly s: number; readonly segments: readonly Segment[] }[];
  readonly pointes: number[];
}

/**
 * Une session qui part en mer (`?biome=sea`) et y reste : à chaque aiguillage, l'enfant prend la
 * branche qui garde la mer. Même chaîne que `TrackStreaming` (voie, aiguillages, gares).
 */
function seaDrive(seed: number, meters: number): SeaDrive {
  const root = createRng(seed);
  const path = new TrackPath();
  const out: SeaDrive = { path: [], branches: [], pointes: [] };
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(root.fork('track'), { biome: 'sea' }),
    junctions: { rng: root.fork('junctions') },
    stations: { rng: root.fork('stations') },
    listener: {
      onBatchAdded: (b) => out.path.push(...b),
      onJunctionCreated: (j) => {
        out.pointes.push(j.s);
        for (const side of ['left', 'right'] as const) {
          out.branches.push({ s: j.s, segments: j.branches[side].segments });
        }
      },
    },
  });
  streamer.setRareBiomes(['sea']);
  for (let guard = 0; path.endS < meters; guard++) {
    if (guard > 20_000) throw new Error('la voie ne progresse plus');
    const j = streamer.pendingJunction;
    if (j) {
      const sea: Side = j.branches.left.biome === 'sea' ? 'left' : 'right';
      streamer.resolve(j.branches[sea].biome === 'sea' ? sea : 'left');
    } else streamer.update(path.endS, path.endS - 20);
  }
  return out;
}

const isSeaBridge = (s: Segment): boolean => s.feature === 'seaBridge';

describe('Ponts de mer (addendum 0.4, jalon C)', () => {
  it('la mer ne pose que des ponts de 48 m, droits et à plat, raboutés par 1 à 3', () => {
    expect(BIOME_DEFS.sea.features.map((f) => f.kind)).toEqual(['seaBridge']);
    expect(FEATURE_LENGTH.seaBridge).toBe(48);
    const runs = new Map<number, number>();
    for (let seed = 1; seed <= 30; seed++) {
      const { path } = seaDrive(seed, 3000);
      let run = 0;
      for (const s of path) {
        if (isSeaBridge(s)) {
          expect(s.kind).toBe('line');
          expect(s.length).toBe(48);
          expect(s.y1).toBe(s.y0);
          run++;
        } else if (run > 0) {
          runs.set(run, (runs.get(run) ?? 0) + 1);
          run = 0;
        }
      }
    }
    expect([...runs.keys()].every((n) => n >= 1 && n <= 3)).toBe(true);
    // Des ponts de 48, 96 et 144 m.
    expect([...runs.keys()].sort()).toEqual([1, 2, 3]);
  });

  // Comme ailleurs depuis la V0.1 : aucune pièce ne commence dans les 108 m avant une pointe (la
  // plus longue, 48 m, finit donc 60 m avant au moins, hors de la préparation de l'aiguillage).
  it('aucune pièce entre la pointe et 110 m, ni ne commence dans les 108 m avant une pointe', () => {
    let inBranch = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const { path, branches, pointes } = seaDrive(seed, 4000);
      for (const b of branches) {
        for (const s of b.segments.filter((x) => x.feature)) {
          expect(s.feature).toBe('seaBridge');
          expect(s.startS - b.s).toBeGreaterThanOrEqual(BRANCH_FREE);
          inBranch++;
        }
      }
      for (const s of path.filter((x) => x.feature && x.feature !== 'station')) {
        for (const p of pointes) {
          const end = s.startS + s.length;
          expect(
            end <= p - (BEFORE_POINTE - 48) || s.startS >= p,
            `graine ${seed} : ${s.feature} ${s.startS.toFixed(1)}–${end.toFixed(1)}, pointe ${p.toFixed(1)}`,
          ).toBe(true);
        }
      }
    }
    // Changement explicite, en mer seulement : la branche prévisualisée a ses ponts.
    expect(inBranch).toBeGreaterThan(20);
  });

  it('les branches prévisualisées hors de la mer n’ont toujours aucune pièce', () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const b of seaDrive(seed, 3000).branches) {
        const other = b.segments.filter((s) => s.biome !== 'sea');
        expect(other.some((s) => s.feature)).toBe(false);
      }
    }
  });

  it('au moins 35 % de la voie en mer sur des ponts (200 graines)', () => {
    let sea = 0;
    let bridges = 0;
    for (let seed = 1; seed <= 200; seed++) {
      for (const s of seaDrive(seed, 2500).path) {
        if (s.biome !== 'sea') continue;
        sea += s.length;
        if (isSeaBridge(s)) bridges += s.length;
      }
    }
    expect(bridges / sea).toBeGreaterThanOrEqual(0.35);
  });

  it('un pont de mer passe toujours au-dessus de l’eau (voie assez haute)', () => {
    const minY = BIOME_DEFS.sea.featureRules?.minTrackY;
    expect(minY).toBeDefined();
    let low = 0;
    for (let seed = 1; seed <= 40; seed++) {
      // Depuis la montagne, la voie arrive parfois 8 m sous la mer à la pointe : elle remonte
      // (4 % au plus) avant le premier pont.
      const gen = new TrackGenerator(createRng(seed), { biome: 'sea', elevation: -8 });
      for (let i = 0; i < 80; i++) {
        const s = gen.next({ feature: true });
        if (s.y0 < (minY as number)) low++;
        if (isSeaBridge(s)) expect(s.y0).toBeGreaterThanOrEqual(minY as number);
      }
    }
    expect(low).toBeGreaterThan(100);
  });

  it('déterministe', () => {
    const key = (d: SeaDrive): string =>
      d.path.map((s) => `${s.piece}:${s.end.x.toFixed(4)}`).join(';');
    expect(key(seaDrive(9, 2000))).toBe(key(seaDrive(9, 2000)));
  });
});
