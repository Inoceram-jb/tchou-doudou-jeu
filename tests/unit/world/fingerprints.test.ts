import { describe, expect, it } from 'vitest';
import { createRng, hashString } from '../../../src/core/Rng';
import { spawnChunkAgents } from '../../../src/life/population';
import { SpontaneousEvents } from '../../../src/life/SpontaneousEvents';
import { BASE_BIOMES } from '../../../src/world/biomes';
import type { Junction, Side } from '../../../src/track/Junction';
import { newPose, type Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';
import { TrackStreamer } from '../../../src/track/TrackStreamer';
import { placeChunkDecor } from '../../../src/world/chunkDecor';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { TerrainField, TERRAIN_RES } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

/**
 * Empreintes de l'existant (addendum 0.4, jalon A) : voies, terrain et décor des graines
 * actuelles. Elles restent vertes jusqu'au jalon R, biomes rares coupés.
 * **Ne jamais les régénérer** (`vitest -u`) sans décision explicite.
 */

const SEEDS = 50;
const JUNCTIONS = 20;

const f = (n: number): string => n.toFixed(3);
const segKey = (s: Segment): string =>
  `${s.piece}|${s.biome}|${f(s.end.x)}|${f(s.end.z)}|${f(s.y1)}|${s.transition?.from ?? '-'}`;
const hash = (text: string): string => hashString(text, 0).toString(16).padStart(8, '0');

/** Choix fixé à chaque aiguillage : alterne selon la graine, pour mêler les deux côtés. */
const choose = (seed: number, id: number): Side => ((seed + id) % 2 === 0 ? 'left' : 'right');

interface Drive {
  readonly segments: Segment[];
  readonly junctions: Junction[];
}

/** Même mise en place que `TrackStreaming` : racine `createRng(seed)`, départ en campagne. */
function drive(seed: number, junctions: number, onJunction?: (line: string) => void): Drive {
  const root = createRng(seed);
  const path = new TrackPath();
  const segments: Segment[] = [];
  const created: Junction[] = [];
  let since: string[] = [];
  const streamer = new TrackStreamer(path, {
    generator: new TrackGenerator(root.fork('track'), { biome: 'countryside' }),
    junctions: { rng: root.fork('junctions') },
    stations: { rng: root.fork('stations') },
    listener: {
      onBatchAdded: (batch) => {
        for (const s of batch) {
          segments.push(s);
          since.push(segKey(s));
        }
      },
      onJunctionCreated: (j) => {
        created.push(j);
        const { left, right } = j.branches;
        const branches = [left, right].map((b) => b.segments.map(segKey).join(';')).join('#');
        onJunction?.(
          `${j.id}:${left.biome}/${right.biome}:${left.color}/${right.color}:` +
            `${hash(since.join(';'))}:${hash(branches)}`,
        );
        since = [];
      },
    },
  });
  for (let guard = 0; created.length < junctions; guard++) {
    if (guard > 10_000) throw new Error('la voie ne progresse plus');
    const pending = streamer.pendingJunction;
    if (pending) streamer.resolve(choose(seed, pending.id));
    else streamer.update(path.endS, path.endS - 20);
  }
  return { segments, junctions: created };
}

describe('Empreintes de l’existant (addendum 0.4, jalon A)', () => {
  it(`voies des graines 1 à ${SEEDS} sur ${JUNCTIONS} aiguillages, les deux branches comprises`, async () => {
    const lines: string[] = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      drive(seed, JUNCTIONS, (line) => lines.push(`${seed} ${line}`));
    }
    expect(lines).toHaveLength(SEEDS * JUNCTIONS);
    await expect(lines.join('\n') + '\n').toMatchFileSnapshot('fixtures/tracks.txt');
  });

  it('terrain (hauteurs, couleurs du sol) et décor de la graine 7 le long de la voie', async () => {
    const seed = 7;
    const root = createRng(seed);
    const { segments } = drive(seed, 8);
    const index = new TrackIndex();
    const field = new TerrainField(root.fork('world'), index);
    for (const s of segments) index.add(s);
    for (const s of segments) field.addCourses(s);
    const chunks: [number, number][] = [];
    const seen = new Set<string>();
    const p = newPose();
    for (const s of segments) {
      s.sample(s.length / 2, p);
      for (const lateral of [-40, 0, 40]) {
        const x = p.x - Math.sin(p.heading) * lateral;
        const z = p.z - Math.cos(p.heading) * lateral;
        const cx = Math.floor(x / CHUNK_SIZE);
        const cz = Math.floor(z / CHUNK_SIZE);
        if (seen.has(`${cx},${cz}`)) continue;
        seen.add(`${cx},${cz}`);
        chunks.push([cx, cz]);
      }
    }
    const n = (TERRAIN_RES + 1) ** 2;
    const heights = new Float32Array(n);
    const colors = new Float32Array(n * 3);
    const decorRng = root.fork('decor');
    const agentRng = root.fork('agents');
    const agentLines: string[] = [];
    const lines = chunks.map(([cx, cz]) => {
      field.fillChunk(cx, cz, heights, colors);
      const items = placeChunkDecor(decorRng, cx, cz, field, index);
      const decor = items.map(
        (d) =>
          `${d.kind}|${f(d.x)}|${f(d.y)}|${f(d.z)}|${f(d.rotation)}|${f(d.scale)}|${f(d.tint)}`,
      );
      const agents = spawnChunkAgents(agentRng, cx, cz, field, index, items);
      if (agents.length > 0) {
        const kinds = [...new Set(agents.map((a) => a.kind))].join(',');
        const detail = agents.map(
          (a) =>
            `${a.kind}|${f(a.x)}|${f(a.z)}|${a.seed}|${f(a.y ?? 0)}|${f(a.heading ?? 0)}|${a.herd ?? '-'}`,
        );
        agentLines.push(`${cx},${cz} ${agents.length}:${kinds}:${hash(detail.join(';'))}`);
      }
      return (
        `${cx},${cz} terrain:${hash(Array.from(heights, f).join(';'))}` +
        `/${hash(Array.from(colors, f).join(';'))} decor:${items.length}:${hash(decor.join(';'))}`
      );
    });
    expect(chunks.length).toBeGreaterThan(40);
    expect(agentLines.length).toBeGreaterThan(10);
    await expect(lines.join('\n') + '\n').toMatchFileSnapshot('fixtures/scenery-seed7.txt');
    await expect(agentLines.join('\n') + '\n').toMatchFileSnapshot('fixtures/agents-seed7.txt');
  });

  it('événements spontanés tirés dans chaque biome de base, de jour et de nuit, passage à niveau devant', async () => {
    const lines: string[] = [];
    for (const biome of BASE_BIOMES) {
      for (const night of [false, true]) {
        const events = new SpontaneousEvents(createRng(7).fork(`events:${biome}:${night}`));
        const ctx = { biome, night, crossingAhead: 100, seaBridgeAhead: null, speed: 8 };
        const drawn: string[] = [];
        for (let t = 0; drawn.length < 40 && t < 100_000; t++) {
          const e = events.update(1, ctx);
          if (e) drawn.push(JSON.stringify(e));
        }
        lines.push(`${biome} ${night ? 'nuit' : 'jour'} ${drawn.join(' ')}`);
      }
    }
    await expect(lines.join('\n') + '\n').toMatchFileSnapshot('fixtures/events.txt');
  });
});
