// @vitest-environment jsdom
import { Group, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { BOING } from '../../../src/copilot/touchFx';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createRng } from '../../../src/core/Rng';
import type { EduOutputs, EduWorld } from '../../../src/edu/eduPorts';
import { EduStage } from '../../../src/edu/EduStage';
import { MilestoneMarkers } from '../../../src/edu/MilestoneMarkers';
import { TrackGenerator } from '../../../src/track/TrackGenerator';
import { TrackPath } from '../../../src/track/TrackPath';

// jsdom n'a pas de canvas 2D : les pastilles restent blanches (sans message d'erreur).
HTMLCanvasElement.prototype.getContext = () => null;

/** Voie droite à plat, bornes réelles, scène de l'éveil réelle (sans WebGL). */
function setup() {
  const gen = new TrackGenerator(createRng(1));
  const path = new TrackPath();
  const origin = new FloatingOrigin();
  const stage = new EduStage(new MeshStandardMaterial(), origin, createRng(2));
  const said: string[] = [];
  const calls: string[] = [];
  // Tout appel au HUD (grand chiffre compris) serait noté : il ne doit plus y en avoir.
  const out = new Proxy(
    {
      say: (key: string | readonly string[]) => said.push(...(Array.isArray(key) ? key : [key])),
      sound: () => {},
    },
    {
      get: (target, name: string) =>
        name in target ? target[name as keyof typeof target] : () => calls.push(name),
    },
  ) as unknown as EduOutputs;
  const world = { path, origin, ground: () => 0 } as unknown as EduWorld;
  const markers = new MilestoneMarkers(world, out, stage, 0);
  for (let i = 0; i < 40; i++) {
    const seg = gen.next({ force: { piece: 'STRAIGHT_16', kind: 'line', length: 16 } });
    const start = path.endS;
    path.append(seg);
    markers.addSegment(seg, start);
  }
  const posts = () => stage.group.children.filter((c): c is Group => c instanceof Group);
  return { stage, markers, said, calls, posts };
}

describe('Borne : le panneau rebondit au passage, plus de grand chiffre au HUD', () => {
  it('fait rebondir la borne passée (et elle seule), puis la rend à sa taille', () => {
    const t = setup();
    const [first, second] = t.posts();
    expect(first?.scale.y).toBe(1);
    t.markers.pass(70); // la première borne est à 60 m au plus tôt
    const heights: number[] = [];
    for (let time = 0; time < BOING.seconds + 0.1; time += 1 / 60) {
      t.stage.update(1 / 60);
      heights.push(first!.scale.y);
      expect(second?.scale.y).toBe(1);
    }
    expect(Math.max(...heights)).toBeGreaterThan(1.1);
    expect(Math.min(...heights)).toBeLessThan(0.95);
    // Elle revient exactement à sa taille ; l'horizontale compense la hauteur pendant le rebond.
    expect(first?.scale.toArray()).toEqual([1, 1, 1]);
    expect(t.said[0]).toMatch(/^n\d+$/);
    expect(t.calls).toEqual([]);
  });
});
