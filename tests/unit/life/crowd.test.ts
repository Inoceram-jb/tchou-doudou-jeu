import { describe, expect, it } from 'vitest';
import { AgentCrowd, MAX_AGENTS } from '../../../src/life/AgentCrowd';
import type { AgentSpawn } from '../../../src/life/population';

const spawns = (n: number, x0 = 0): AgentSpawn[] =>
  Array.from({ length: n }, (_, i) => ({ kind: 'cow', x: x0 + i * 3, z: 0, seed: i + 1 }));

describe('AgentCrowd — les agents vivants, par chunk', () => {
  it('ajoute et retire les agents avec leur chunk', () => {
    const crowd = new AgentCrowd(() => 0);
    crowd.add('a', spawns(3));
    crowd.add('b', spawns(2, 100));
    expect(crowd.count).toBe(5);
    crowd.remove('a');
    expect(crowd.count).toBe(2);
    crowd.remove('inconnu');
    expect(crowd.count).toBe(2);
  });

  it('ne dépasse jamais le plafond d’agents', () => {
    const crowd = new AgentCrowd(() => 0);
    for (let i = 0; i < 100; i++) crowd.add(`c${i}`, spawns(5, i * 50));
    expect(crowd.count).toBeLessThanOrEqual(MAX_AGENTS);
  });

  it('le sifflet fait réagir ceux qui sont à portée et dit qui a réagi', () => {
    const crowd = new AgentCrowd(() => 0);
    crowd.add('a', spawns(2));
    crowd.add('b', spawns(2, 500));
    const reacted = crowd.whistle(0, 10, 0);
    expect(reacted.map((r) => r.kind)).toEqual(['cow', 'cow']);
    expect(reacted.every((r) => Math.abs(r.x) < 10)).toBe(true);
  });

  it('suit la hauteur du terrain sous chaque agent', () => {
    const crowd = new AgentCrowd((x) => x * 0.1);
    crowd.add('a', spawns(1, 20));
    crowd.update(0.1, false);
    const [agent] = [...crowd.agents()];
    expect(agent!.y).toBeCloseTo(2, 5);
  });

  it('un agent perché garde la hauteur de son perchoir', () => {
    const crowd = new AgentCrowd(() => 0);
    crowd.add('a', [{ kind: 'owl', x: 4, z: 2, seed: 7, y: 5.2 }]);
    for (let i = 0; i < 60; i++) crowd.update(0.05, true);
    crowd.whistle(4, 10, 0);
    for (let i = 0; i < 60; i++) crowd.update(0.05, true);
    const [owl] = [...crowd.agents()];
    expect(owl!.y).toBe(5.2);
  });

  it('la nuit, les agents dorment', () => {
    const crowd = new AgentCrowd(() => 0);
    crowd.add('a', spawns(2));
    for (let i = 0; i < 60; i++) crowd.update(0.05, true);
    for (const a of crowd.agents()) expect(a.agent.state).toBe('sleep');
  });
});
