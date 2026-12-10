import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Agent } from '../../../src/life/Agent';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { AGENT_INFO } from '../../../src/life/agentKinds';
import { spawnChunkAgents } from '../../../src/life/population';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { harbourGullSpot } from '../../../src/world/harbour';
import { SEA_Y } from '../../../src/world/sea';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

const STEP = 1 / 30;
const HOME = { x: 100, z: 50 };

function fly(gull: Agent, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    gull.update(STEP);
    each?.();
  }
}

describe('Les mouettes (addendum 0.4, jalon D)', () => {
  it('tournent en rond dans le ciel, au-dessus de leur point, sans jamais se poser', () => {
    const info = AGENT_INFO.gull;
    expect(info.habitat).toBe('air');
    expect(info.sound).toBe('gull');
    const gull = new Agent('gull', HOME.x, HOME.z, createRng(5));
    const seen = new Set<string>();
    fly(gull, 20, () => {
      const p = gull.pose;
      const r = Math.hypot(p.x - HOME.x, p.z - HOME.z);
      expect(r).toBeCloseTo(info.roam, 1);
      expect(p.lift).toBeGreaterThan((info.soar?.altitude ?? 0) - 1);
      expect(p.visible).toBe(true);
      seen.add(`${Math.round(p.x)},${Math.round(p.z)}`);
    });
    // Elle fait le tour : elle passe par bien des endroits du cercle.
    expect(seen.size).toBeGreaterThan(20);
  });

  it('au sifflet, elle crie et pique vers l’eau, puis reprend son vol', () => {
    const gull = new Agent('gull', HOME.x, HOME.z, createRng(6));
    fly(gull, 1);
    const cruise = gull.pose.lift;
    expect(gull.whistle(HOME.x, HOME.z + 20, 0)).toBe(true);
    let low = cruise;
    fly(gull, 2, () => (low = Math.min(low, gull.pose.lift)));
    expect(cruise - low).toBeGreaterThan(1.5);
    fly(gull, 1);
    expect(gull.state).not.toBe('react');
    expect(gull.pose.lift).toBeGreaterThan(cruise - 1);
  });

  it('la nuit, elles sont rentrées : invisibles, et le sifflet ne les réveille pas', () => {
    const gull = new Agent('gull', HOME.x, HOME.z, createRng(7));
    gull.setNight(true);
    fly(gull, 2);
    expect(gull.pose.visible).toBe(false);
    expect(gull.whistle(HOME.x, HOME.z, 0)).toBe(false);
    gull.setNight(false);
    fly(gull, 1);
    expect(gull.pose.visible).toBe(true);
  });

  it('volent à hauteur fixe au-dessus de la mer, quel que soit le sol sous elles', () => {
    const crowd = new AgentCrowd((x) => x * 0.1);
    crowd.add('a', [{ kind: 'gull', x: 0, z: 0, seed: 1 }]);
    for (let i = 0; i < 300; i++) crowd.update(STEP, false);
    expect([...crowd.agents()][0]?.y).toBe(SEA_Y);
  });

  it('au port, une volée de mouettes tourne au-dessus du quai', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const root = createRng(seed);
      const gen = new TrackGenerator(root.fork('track'), { biome: 'sea' });
      const index = new TrackIndex();
      const segs: Segment[] = [];
      for (let s = 0; s < 400;) {
        const seg = gen.next({ feature: true });
        segs.push(seg);
        index.add(seg);
        s += seg.length;
      }
      const field = new TerrainField(root.fork('world'), index);
      for (const seg of segs) field.addCourses(seg);
      const spot = harbourGullSpot(segs.find((s) => s.feature === 'harbour') as Segment);
      const cx = Math.floor(spot.x / CHUNK_SIZE);
      const cz = Math.floor(spot.z / CHUNK_SIZE);
      const gulls = spawnChunkAgents(root.fork('agents'), cx, cz, field, index).filter(
        (a) => a.kind === 'gull' && Math.hypot(a.x - spot.x, a.z - spot.z) < 4,
      );
      expect(gulls.length, `graine ${seed}`).toBeGreaterThanOrEqual(3);
    }
  });
});
