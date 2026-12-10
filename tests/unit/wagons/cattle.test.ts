import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Agent } from '../../../src/life/Agent';
import type { AgentKind } from '../../../src/life/agentKinds';
import { CATTLE_REACH, beastsHeard, nearestBeast } from '../../../src/wagons/cattle';

const beast = (kind: AgentKind, x: number, z: number): { agent: Agent } => ({
  agent: new Agent(kind, x, z, createRng(3)),
});

describe('Bétail : les bêtes du pré auxquelles le wagon répond (addendum 0.3 §8)', () => {
  it('la vache, le mouton ou la chèvre la plus proche du wagon, à portée', () => {
    const cow = beast('cow', 0, 15);
    const goat = beast('goat', 0, -12);
    const near = [beast('chicken', 0, 3), beast('dog', 2, 2), cow, goat];
    expect(nearestBeast(near, 0, 0)).toBe(goat.agent);
    expect(nearestBeast([cow, beast('sheep', 5, 9)], 0, 0)?.kind).toBe('sheep');
    expect(nearestBeast([beast('cow', 0, CATTLE_REACH + 1)], 0, 0)).toBeNull();
    expect(nearestBeast([beast('pedestrian', 0, 5)], 0, 0)).toBeNull();
  });

  it('pas une bête endormie, ni une bête qui réagit déjà', () => {
    const busy = beast('cow', 0, 10);
    busy.agent.whistle(0, 0, 0);
    const asleep = beast('sheep', 0, 12);
    asleep.agent.setNight(true);
    asleep.agent.update(1 / 30);
    expect(nearestBeast([busy, asleep], 0, 0)).toBeNull();
  });

  it('au sifflet : le wagon répond si une vache, un mouton ou une chèvre a réagi', () => {
    expect(beastsHeard([{ kind: 'chicken' }])).toBe(false);
    expect(beastsHeard([{ kind: 'chicken' }, { kind: 'goat' }])).toBe(true);
    expect(beastsHeard([])).toBe(false);
  });
});
