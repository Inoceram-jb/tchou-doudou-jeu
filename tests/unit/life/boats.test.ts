import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Agent } from '../../../src/life/Agent';
import { AgentCrowd } from '../../../src/life/AgentCrowd';
import { AGENT_INFO } from '../../../src/life/agentKinds';
import { spawnChunkAgents } from '../../../src/life/population';
import type { Segment } from '../../../src/track/segments';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { CHUNK_SIZE } from '../../../src/world/chunks';
import { harbourMoorings } from '../../../src/world/harbour';
import { SEA_Y } from '../../../src/world/sea';
import { TerrainField } from '../../../src/world/terrain';
import { TrackIndex } from '../../../src/world/TrackIndex';

const STEP = 1 / 30;

function run(agent: Agent, seconds: number, each?: () => void): void {
  for (let t = 0; t < seconds; t += STEP) {
    agent.update(STEP);
    each?.();
  }
}

describe('Les bateaux (addendum 0.4, jalon D)', () => {
  it('vivent sur l’eau et répondent au sifflet par un « pouet » : la proue se lève', () => {
    expect(AGENT_INFO.boat.habitat).toBe('water');
    expect(AGENT_INFO.boat.sound).toBe('toot');
    const boat = new Agent('boat', 100, 50, createRng(3));
    run(boat, 2);
    expect(boat.whistle(100, 20, 0)).toBe(true);
    let lift = 0;
    let pitch = 0;
    run(boat, 1, () => {
      lift = Math.max(lift, boat.pose.lift);
      pitch = Math.min(pitch, boat.pose.pitch);
    });
    expect(lift).toBeGreaterThan(0.1);
    expect(pitch).toBeLessThan(-0.05);
    // Il ne fuit pas : il reste près de son mouillage.
    expect(Math.hypot(boat.pose.x - 100, boat.pose.z - 50)).toBeLessThan(AGENT_INFO.boat.roam + 1);
  });

  it('la nuit, il reste à flot, visible, sans bouger ni répondre', () => {
    const boat = new Agent('boat', 100, 50, createRng(4));
    boat.setNight(true);
    run(boat, 3);
    const { x, z } = boat.pose;
    run(boat, 3);
    expect(boat.pose.visible).toBe(true);
    expect(boat.pose.squash).toBe(1);
    expect([boat.pose.x, boat.pose.z]).toEqual([x, z]);
    expect(boat.whistle(100, 50, 0)).toBe(false);
  });

  it('flotte au niveau de la mer, quel que soit le fond sous lui', () => {
    const crowd = new AgentCrowd(() => -5);
    crowd.add('a', [{ kind: 'boat', x: 0, z: 0, seed: 1 }]);
    for (let i = 0; i < 300; i++) crowd.update(STEP, false);
    const [live] = [...crowd.agents()];
    expect(live?.y).toBe(SEA_Y);
  });

  it('au port, des bateaux amarrés le long du mur, sur l’eau', () => {
    let moored = 0;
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
      const harbour = segs.find((s) => s.feature === 'harbour') as Segment;
      const moorings = harbourMoorings(harbour);
      expect(moorings.length).toBeGreaterThanOrEqual(2);
      expect(moorings.length).toBeLessThanOrEqual(3);
      const chunks = new Set(
        moorings.map((m) => `${Math.floor(m.x / CHUNK_SIZE)},${Math.floor(m.z / CHUNK_SIZE)}`),
      );
      const boats = [...chunks].flatMap((key) => {
        const [cx, cz] = key.split(',').map(Number) as [number, number];
        return spawnChunkAgents(root.fork('agents'), cx, cz, field, index);
      });
      for (const m of moorings) {
        expect(field.isWater(m.x, m.z)).toBe(true);
        const boat = boats.find((a) => a.kind === 'boat' && a.x === m.x && a.z === m.z);
        expect(boat, `graine ${seed}`).toBeDefined();
        moored++;
      }
    }
    expect(moored).toBeGreaterThanOrEqual(12);
  });
});
