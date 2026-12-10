import { Euler, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { createRng } from '../../../src/core/Rng';
import { Agent } from '../../../src/life/Agent';
import { AGENT_INFO, AGENT_KINDS, type AgentKind } from '../../../src/life/agentKinds';
import { createAnimalGeometry } from '../../../src/models/animals';

const STEP = 1 / 30;
const LYING = AGENT_KINDS.filter((k) => AGENT_INFO[k].sleep === 'lieDown');

/** Un animal endormi depuis `seconds` (la nuit tombe au départ). */
function asleep(kind: AgentKind, seed: number, seconds = 3): Agent {
  const agent = new Agent(kind, 0, 0, createRng(seed));
  agent.setNight(true);
  for (let t = 0; t < seconds; t += STEP) agent.update(STEP);
  return agent;
}

/** Plus bas et plus haut sommets du modèle dans la pose de l'agent (repère du modèle). */
function extent(kind: AgentKind, agent: Agent): { low: number; high: number } {
  const p = agent.pose;
  const g = createAnimalGeometry(kind);
  const pos = g.getAttribute('position');
  // Même rotation qu'`AgentView` (ordre YZX : cap, tangage, roulis), cap nul.
  const m = new Matrix4().makeRotationFromEuler(new Euler(p.roll, 0, p.pitch, 'YZX'));
  const v = new Vector3();
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(m);
    low = Math.min(low, v.y + p.lift);
    high = Math.max(high, v.y + p.lift);
  }
  return { low, high };
}

describe('Le sommeil couché (0.7 D7, option A)', () => {
  it('six espèces se couchent', () => {
    expect([...LYING].sort()).toEqual(['camel', 'cow', 'deer', 'goat', 'gummyBear', 'sheep']);
  });

  it('la figurine bascule sur le flanc (l’ourson sur le dos), sans être écrasée', () => {
    for (const kind of LYING) {
      const p = asleep(kind, 3).pose;
      expect(p.squash, kind).toBe(1);
      if (kind === 'gummyBear') {
        expect(p.pitch, kind).toBeCloseTo(Math.PI / 2, 5);
        expect(p.roll, kind).toBe(0);
      } else {
        expect(Math.abs(p.roll), kind).toBeCloseTo(Math.PI / 2, 5);
        expect(p.pitch, kind).toBe(0);
      }
    }
  });

  it('couchée, elle repose sur le sol : ni enfoncée, ni en l’air, et plus basse que debout', () => {
    for (const kind of LYING) {
      for (const seed of [1, 2, 3, 4]) {
        const agent = asleep(kind, seed);
        const { low, high } = extent(kind, agent);
        expect(low, `${kind}, graine ${seed}`).toBeGreaterThan(-0.08);
        expect(low, `${kind}, graine ${seed}`).toBeLessThan(0.05);
        const standing = createAnimalGeometry(kind);
        standing.computeBoundingBox();
        expect(high, kind).toBeLessThan(standing.boundingBox!.max.y);
      }
    }
  });

  it('le côté dépend de la graine : dans un troupeau, certaines à gauche, d’autres à droite', () => {
    const sides = new Set<number>();
    for (let seed = 1; seed <= 12; seed++) sides.add(Math.sign(asleep('sheep', seed).pose.roll));
    expect(sides).toEqual(new Set([-1, 1]));
  });

  it('elle respire lentement (le corps monte et descend un peu), pas toutes ensemble', () => {
    const lifts = (seed: number): number[] => {
      const agent = asleep('cow', seed);
      const out: number[] = [];
      for (let t = 0; t < 6; t += STEP) {
        agent.update(STEP);
        out.push(agent.pose.lift);
      }
      return out;
    };
    const a = lifts(1);
    const range = Math.max(...a) - Math.min(...a);
    expect(range).toBeGreaterThan(0.01);
    expect(range).toBeLessThan(0.06);
    // Lente : d'une image à l'autre, presque rien.
    for (let i = 1; i < a.length; i++) expect(Math.abs(a[i]! - a[i - 1]!)).toBeLessThan(0.003);
    const b = lifts(2);
    expect(a.some((v, i) => Math.abs(v - b[i]!) > 0.005)).toBe(true);
  });

  it('elle se couche en douceur, et se relève d’un coup au matin', () => {
    const agent = asleep('cow', 1, 0.3);
    expect(Math.abs(agent.pose.roll)).toBeGreaterThan(0.05);
    expect(Math.abs(agent.pose.roll)).toBeLessThan(1.4);
    agent.setNight(false);
    agent.update(STEP);
    expect(agent.pose.roll).toBe(0);
    expect(agent.pose.lift).toBe(0);
  });
});
