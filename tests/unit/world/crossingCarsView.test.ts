import { Matrix4, MeshStandardMaterial, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createRng } from '../../../src/core/Rng';
import { lineSegment, type Segment } from '../../../src/track/segments';
import { CrossingCarsView } from '../../../src/world/CrossingCarsView';
import { crossingTrack as crossing } from './crossingTrack';

const ground = (): number => 2;
const yOf = (view: CrossingCarsView, i: number): number =>
  new Vector3().setFromMatrixPosition(
    (() => {
      const m = new Matrix4();
      view.mesh.getMatrixAt(i, m);
      return m;
    })(),
  ).y;

function make(origin = new FloatingOrigin()): CrossingCarsView {
  return new CrossingCarsView(createRng(4), origin, new MeshStandardMaterial());
}

describe('CrossingCarsView — les voitures en attente, un seul maillage instancié', () => {
  it('une ou deux voitures par passage à niveau, rien ailleurs, reprises avec la pièce', () => {
    const view = make();
    const a = crossing(0, 10);
    view.add(a.seg, a.courses, ground);
    view.update(0);
    const n = view.count;
    expect(n).toBeGreaterThanOrEqual(1);
    expect(n).toBeLessThanOrEqual(2);
    expect(view.waitingAt(10)).toBe(n);
    const plain: Segment = lineSegment({ x: 0, z: 0, heading: 0 }, 16, { piece: 'S', index: 3 });
    view.add(plain, [], ground);
    view.update(0);
    expect(view.count).toBe(n);
    view.remove(a.seg);
    view.update(0);
    expect(view.count).toBe(0);
    expect(view.mesh.visible).toBe(false);
    expect(view.waitingAt(10)).toBe(0);
    view.dispose();
  });

  it('absentes quand le cortège occupe le passage, de retour ensuite', () => {
    const view = make();
    const a = crossing(0, 10);
    const b = crossing(200, 20);
    view.add(a.seg, a.courses, ground);
    view.add(b.seg, b.courses, ground);
    view.update(0);
    const all = view.count;
    view.hide(20);
    view.update(0);
    expect(view.waitingAt(20)).toBe(0);
    expect(view.waitingAt(10)).toBeGreaterThan(0);
    expect(view.count).toBe(view.waitingAt(10));
    view.hide(null);
    view.update(0);
    expect(view.count).toBe(all);
    view.dispose();
  });

  it('elles klaxonnent en sautillant, puis se reposent sur la route', () => {
    const view = make();
    const a = crossing(0, 10);
    view.add(a.seg, a.courses, ground);
    view.update(0);
    const rest = yOf(view, 0);
    expect(rest).toBeCloseTo(2.1, 5);
    view.honk(10);
    view.update(0.25);
    expect(yOf(view, 0)).toBeGreaterThan(rest + 0.3);
    view.update(0.4);
    expect(yOf(view, 0)).toBeCloseTo(rest, 5);
    view.dispose();
  });

  it('se recalent au changement d’origine', () => {
    const origin = new FloatingOrigin();
    const view = make(origin);
    const a = crossing(1500, 10);
    view.add(a.seg, a.courses, ground);
    view.update(0);
    const m = new Matrix4();
    view.mesh.getMatrixAt(0, m);
    const before = new Vector3().setFromMatrixPosition(m).x;
    origin.update(1500, 0);
    view.onOriginShift();
    view.update(0);
    view.mesh.getMatrixAt(0, m);
    // À 1 500 m, le flottant 32 bits de la matrice ne garde que le dixième de millimètre.
    expect(new Vector3().setFromMatrixPosition(m).x).toBeCloseTo(before - origin.x, 3);
    view.dispose();
  });
});
