import { Matrix4, MeshStandardMaterial, Vector3, type InstancedMesh } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { TOY_BALLOON_DROP } from '../../../src/models/wagonProps';
import {
  createLocomotive,
  createWagon,
  createWheelGeometry,
  TOY_WAGON_BALLOONS,
  type VehicleModel,
} from '../../../src/models/vehicles';
import { TRACK_TOP_Y } from '../../../src/track/trackMesh';
import { newVehiclePose } from '../../../src/train/Consist';
import { TrainView } from '../../../src/train/TrainView';
import { BALLOON_REFILL, BALLOON_REFILLED } from '../../../src/wagons/toys';

const STEP = 1 / 60;

/** Loco, jouets (1), voyageurs, jouets (3) : les véhicules en file le long de +X. */
function scene(models: VehicleModel[] = toyTrain()) {
  const view = new TrainView(
    models,
    [],
    createWheelGeometry(),
    new MeshStandardMaterial(),
    new FloatingOrigin(),
  );
  const poses = models.map((_, i) => ({ ...newVehiclePose(), x: -5 * i }));
  const balloons = view.group.getObjectByName('wagonBalloons') as InstancedMesh | undefined;
  const update = (dt: number) => view.update(poses, 0, dt);
  return { view, poses, balloons, update };
}

const toyTrain = (): VehicleModel[] => [
  createLocomotive('steam'),
  createWagon('toys', 'violet'),
  createWagon('passenger', 'sky'),
  createWagon('toys', 'sun'),
];

const m = new Matrix4();
/** Position et hauteur (longueur de la colonne y : `decompose` rend 1 pour une matrice nulle). */
function balloon(mesh: InstancedMesh, i: number): { at: Vector3; height: number } {
  mesh.getMatrixAt(i, m);
  const height = new Vector3().setFromMatrixColumn(m, 1).length();
  return { at: new Vector3().setFromMatrixPosition(m), height };
}

describe('TrainView — les ballons du wagon de jouets (19 novembre 2026)', () => {
  it('la carrosserie n’a plus de ballons : ils sont à part, un seul maillage pour le train', () => {
    const body = createWagon('toys', 'violet').geometry;
    body.computeBoundingBox();
    // Le plus haut de la carrosserie : les cornes de la girafe (2,76 m) ; un ballon monte à 3,2.
    expect(body.boundingBox!.max.y).toBeLessThan(2.9);
    const { balloons } = scene();
    expect(balloons).toBeDefined();
    expect(balloons!.count).toBe(2 * TOY_WAGON_BALLOONS.length);
  });

  it('chaque ballon est à sa place sur son wagon, entier', () => {
    const { balloons, update } = scene();
    update(STEP);
    const slot = TOY_WAGON_BALLOONS[0]!;
    const first = balloon(balloons!, 0);
    // Wagon 1 en x = −5, cap 0 : le repère local est celui du monde.
    expect(first.at.x).toBeCloseTo(-5 + slot.x, 5);
    expect(first.at.y).toBeCloseTo(TRACK_TOP_Y + slot.y, 5);
    expect(first.at.z).toBeCloseTo(slot.z, 5);
    expect(first.height).toBeCloseTo(1, 5);
    // Ceux du wagon 3.
    expect(balloon(balloons!, 3).at.x).toBeCloseTo(-15 + slot.x, 5);
  });

  it('ceux qui s’envolent quittent leur wagon ; les autres restent', () => {
    const { view, balloons, update } = scene();
    expect(view.popBalloons(1, 3)).toEqual(TOY_WAGON_BALLOONS);
    expect(view.popBalloons(1, 3)).toEqual([]);
    // Wagon de voyageurs : pas de ballon.
    expect(view.popBalloons(2, 3)).toEqual([]);
    update(STEP);
    for (const i of [0, 1, 2]) expect(balloon(balloons!, i).height).toBe(0);
    for (const i of [3, 4, 5]) expect(balloon(balloons!, i).height).toBeCloseTo(1, 5);
  });

  it('quelques secondes après, ils regonflent depuis le fond du wagon, puis reprennent leur place', () => {
    const { view, balloons, update } = scene();
    view.popBalloons(3, 1);
    update(BALLOON_REFILL.wait + BALLOON_REFILL.grow / 2);
    const growing = balloon(balloons!, 3);
    const slot = TOY_WAGON_BALLOONS[0]!;
    expect(growing.height).toBeGreaterThan(0.3);
    expect(growing.height).toBeLessThan(1);
    // Le bout de la ficelle reste au fond du wagon : le ballon monte en gonflant.
    const bottom = TRACK_TOP_Y + slot.y - TOY_BALLOON_DROP;
    expect(growing.at.y - growing.height * TOY_BALLOON_DROP).toBeCloseTo(bottom, 5);
    update(BALLOON_REFILLED);
    const back = balloon(balloons!, 3);
    expect(back.height).toBeCloseTo(1, 5);
    expect(back.at.y).toBeCloseTo(TRACK_TOP_Y + slot.y, 5);
    expect(view.popBalloons(3, 1)).toEqual([slot]);
  });

  it('le copilote touche un ballon : c’est son wagon qui est touché', () => {
    const { view, balloons } = scene();
    expect(view.vehicleOf(balloons!, 1)).toBe(1);
    expect(view.vehicleOf(balloons!, 4)).toBe(3);
  });

  it('sans wagon de jouets, pas de maillage de ballons (pas de draw call de plus)', () => {
    const { balloons, view } = scene([createLocomotive('steam'), createWagon('logs', 'sky')]);
    expect(balloons).toBeUndefined();
    expect(view.popBalloons(1, 3)).toEqual([]);
  });
});
