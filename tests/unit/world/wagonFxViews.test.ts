import { Matrix4, MeshStandardMaterial, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { FLOWER_CAPACITY, FLOWER_SETTLED } from '../../../src/wagons/tank';
import { BALLOON_FLIGHT } from '../../../src/wagons/toys';
import { FlowerView } from '../../../src/world/FlowerView';
import { SprayView } from '../../../src/world/SprayView';
import { ToyBalloonsView } from '../../../src/world/ToyBalloonsView';

const m = new Matrix4();
/** Position et échelle d'une instance (`decompose` rend 1 pour une échelle nulle : on mesure). */
const at = (mesh: InstancedMesh, i: number): { p: Vector3; s: Vector3 } => {
  mesh.getMatrixAt(i, m);
  const e = m.elements;
  const len = (a: number): number => Math.hypot(e[a]!, e[a + 1]!, e[a + 2]!);
  return { p: new Vector3().setFromMatrixPosition(m), s: new Vector3(len(0), len(4), len(8)) };
};
const material = new MeshStandardMaterial();

describe('FlowerView — les fleurs de la citerne, un seul maillage instancié', () => {
  it('invisible le temps du vol des gouttes, puis elle pousse et reste droite', () => {
    const view = new FlowerView(new FloatingOrigin(), material);
    view.plant(10, 2, 5, 'tomato', 0, 0.5);
    view.update(0.1);
    expect(view.count).toBe(1);
    expect(view.mesh.visible).toBe(true);
    expect(at(view.mesh, 0).s.y).toBe(0);
    view.update(0.5);
    expect(at(view.mesh, 0).s.y).toBeGreaterThan(0);
    for (let t = 0; t < FLOWER_SETTLED + 0.5; t += 0.05) view.update(0.05);
    const { p, s } = at(view.mesh, 0);
    expect(s.y).toBeCloseTo(1, 5);
    expect([p.x, p.y, p.z]).toEqual([10, 2, 5]);
    view.dispose();
  });

  it('à nombre fixe : la plus ancienne est reprise', () => {
    const view = new FlowerView(new FloatingOrigin(), material);
    for (let i = 0; i < FLOWER_CAPACITY; i++) view.plant(i, 0, 0, 'sky', 0, 0);
    view.plant(500, 0, 0, 'violet', 0, 0);
    for (let t = 0; t < 2; t += 0.05) view.update(0.05);
    expect(view.count).toBe(FLOWER_CAPACITY);
    expect(view.planted).toBe(FLOWER_CAPACITY + 1);
    expect(at(view.mesh, 0).p.x).toBe(500);
    expect(at(view.mesh, 1).p.x).toBe(1);
    view.dispose();
  });

  it('se recale au changement d’origine', () => {
    const origin = new FloatingOrigin();
    const view = new FlowerView(origin, material);
    view.plant(1500, 0, 30, 'orange', 0, 0);
    for (let t = 0; t < 2; t += 0.05) view.update(0.05);
    origin.update(1500, 0);
    view.onOriginShift();
    view.update(0.016);
    expect(at(view.mesh, 0).p.x).toBe(0);
    view.dispose();
  });
});

describe('SprayView — le jet de la citerne', () => {
  it('une goutte part, retombe, et disparaît sous le niveau donné', () => {
    const view = new SprayView(new FloatingOrigin(), material);
    view.emit(0, 2, 0, 0, 2, 3, 1);
    view.update(0.016);
    expect(view.count).toBe(1);
    const first = at(view.mesh, 0).p;
    expect(first.z).toBeGreaterThan(0);
    for (let t = 0; t < 2; t += 0.016) view.update(0.016);
    expect(view.count).toBe(0);
    expect(view.mesh.visible).toBe(false);
    view.dispose();
  });

  it('réserve bornée : les plus anciennes gouttes cèdent la place', () => {
    const view = new SprayView(new FloatingOrigin(), material);
    for (let i = 0; i < 1000; i++) view.emit(0, 2, 0, 0, 1, 1, 0);
    view.update(0.016);
    expect(view.count).toBeLessThanOrEqual(view.mesh.instanceMatrix.count);
    expect(view.count).toBeGreaterThan(0);
    view.dispose();
  });
});

describe('ToyBalloonsView — les ballons du wagon de jouets', () => {
  it('lâchés, ils montent et dérivent vers le quai, puis disparaissent', () => {
    const view = new ToyBalloonsView(new FloatingOrigin(), material);
    // Voie vers +X, quai à gauche (−Z).
    view.release(10, 3, 0, 0, 1, 0, 'sun');
    view.release(10, 3, 0, 0, 1, 0, 'sky');
    view.update(0.016);
    expect(view.count).toBe(2);
    for (let t = 0; t < 4; t += 0.05) view.update(0.05);
    const { p } = at(view.mesh, 0);
    expect(p.y).toBeGreaterThan(3 + 4);
    expect(p.z).toBeLessThan(-1);
    for (let t = 0; t < BALLOON_FLIGHT.life; t += 0.05) view.update(0.05);
    expect(view.count).toBe(0);
    view.dispose();
  });

  it('lâché d’un train qui roule, il part avec lui vers l’avant', () => {
    const view = new ToyBalloonsView(new FloatingOrigin(), material);
    view.release(0, 3, 0, 0, -1, 10, 'tomato');
    for (let t = 0; t < 1; t += 0.05) view.update(0.05);
    expect(at(view.mesh, 0).p.x).toBeGreaterThan(4);
    view.dispose();
  });
});
