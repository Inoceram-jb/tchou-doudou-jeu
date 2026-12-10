import { Mesh, MeshStandardMaterial, Vector3, type BufferGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { FloatingOrigin } from '../../../src/core/FloatingOrigin';
import { createCakeMound } from '../../../src/models/cakeMound';
import { FEATURE_LENGTH } from '../../../src/track/PieceCatalog';
import { lineSegment, type Segment } from '../../../src/track/segments';
import type { FeatureKind } from '../../../src/world/biomes';
import type { BiomeId } from '../../../src/world/biomeIds';
import { ROAD_LIFT } from '../../../src/world/courseRibbon';
import { coursesFor } from '../../../src/world/featureCourses';
import { FeatureView } from '../../../src/world/FeatureView';
import { TrackIndex } from '../../../src/world/TrackIndex';

const piece = (feature: FeatureKind, x: number, index: number): Segment =>
  lineSegment({ x, z: 0, heading: 0 }, FEATURE_LENGTH[feature], {
    piece: feature.toUpperCase(),
    index,
    startS: x,
    feature,
  });

describe('FeatureView — rendu des pièces spéciales', () => {
  const make = () => new FeatureView(new MeshStandardMaterial(), new FloatingOrigin());
  const far = new Vector3(-500, 50, 0);

  it('pose et recycle les pièces (pool), en ignorant la voie ordinaire', () => {
    const view = make();
    const plain = lineSegment({ x: 0, z: 0, heading: 0 }, 16, { piece: 'STRAIGHT_16', index: 0 });
    view.add(plain);
    expect(view.liveCount).toBe(0);
    const bridge = piece('bridge', 100, 1);
    view.add(bridge);
    expect(view.liveCount).toBe(1);
    const placed = view.group.children[0]!;
    expect(placed.position.x).toBe(100);
    view.remove(bridge);
    expect(view.liveCount).toBe(0);
    view.add(piece('bridge', 300, 2));
    expect(view.group.children[0]).toBe(placed);
    view.dispose();
  });

  it('au désert, le tunnel traverse une butte rouge ; recyclé ailleurs, la butte d’herbe', () => {
    const view = make();
    const tunnel = (x: number, index: number, biome: BiomeId): Segment =>
      lineSegment({ x, z: 0, heading: 0 }, FEATURE_LENGTH.tunnel, {
        piece: 'TUNNEL',
        index,
        startS: x,
        feature: 'tunnel',
        biome,
      });
    const sandy = tunnel(100, 1, 'desert');
    view.add(sandy);
    expect(view.moundOf(100)).toBe('redButte');
    view.remove(sandy);
    view.add(tunnel(300, 2, 'mountain'));
    expect(view.moundOf(300)).toBe('grass');
    view.dispose();
  });

  it('en Bonbons, le tunnel traverse un gâteau, dont les bougies s’allument la nuit', () => {
    const view = make();
    const sweet = lineSegment({ x: 100, z: 0, heading: 0 }, FEATURE_LENGTH.tunnel, {
      piece: 'TUNNEL',
      index: 1,
      startS: 100,
      feature: 'tunnel',
      biome: 'candy',
    });
    view.add(sweet);
    expect(view.moundOf(100)).toBe('cake');
    const glow = createCakeMound().getAttribute('glow');
    const lit = Array.from({ length: glow.count }, (_, i) => glow.getX(i)).filter((g) => g > 0);
    expect(lit.length).toBeGreaterThan(0);
    view.dispose();
  });

  it('les voitures du passage à niveau suivent la pièce : posées et reprises avec elle', () => {
    const seen: string[] = [];
    const view = new FeatureView(new MeshStandardMaterial(), new FloatingOrigin(), {
      add: (seg) => seen.push(`+${seg.index}`),
      remove: (seg) => seen.push(`-${seg.index}`),
    });
    const crossing = piece('crossing', 500, 7);
    view.add(crossing);
    view.add(crossing);
    view.add(lineSegment({ x: 0, z: 0, heading: 0 }, 16, { piece: 'STRAIGHT_16', index: 2 }));
    view.remove(crossing);
    view.remove(crossing);
    expect(seen).toEqual(['+7', '-7']);
    view.dispose();
  });

  it('refait les rubans d’un tronçon sur le sol du moment (0.7 D3, la route coupée près d’une gare)', () => {
    const view = make();
    const crossing = piece('crossing', 500, 7);
    const index = new TrackIndex();
    index.add(crossing);
    let ground = 0;
    view.add(crossing, coursesFor(crossing, index), () => ground);
    expect(view.ribbonCount).toBe(1);
    /** Plus haut sommet du ruban posé (les pièces sont des groupes, les rubans des maillages). */
    const top = (): number => {
      let y = -Infinity;
      for (const child of view.group.children) {
        if (!(child instanceof Mesh)) continue;
        const g = child.geometry as BufferGeometry;
        const pos = g.getAttribute('position');
        for (let i = 0; i < g.drawRange.count; i++) y = Math.max(y, pos.getY(i));
      }
      return y;
    };
    expect(top()).toBeCloseTo(ROAD_LIFT);
    // Une gare rehausse le sol plus loin : le passage à niveau n'est pas dans son tronçon.
    ground = 2;
    view.refreshNear(0, 450);
    expect(top()).toBeCloseTo(ROAD_LIFT);
    view.refreshNear(450, 600);
    expect(top()).toBeCloseTo(2 + ROAD_LIFT);
    view.dispose();
  });

  it('les barrières se baissent quand le train approche, puis se relèvent', () => {
    const view = make();
    view.add(piece('crossing', 500, 1));
    view.update(0.1, 300, 280, false, far);
    expect(view.barrierAngle(500)).toBeGreaterThan(1.4);
    for (let i = 0; i < 40; i++) view.update(0.1, 470, 450, false, far);
    expect(view.barrierAngle(500)).toBeCloseTo(0, 2);
    for (let i = 0; i < 40; i++) view.update(0.1, 560, 540, false, far);
    expect(view.barrierAngle(500)).toBeGreaterThan(1.4);
    view.dispose();
  });

  it('la butte du tunnel s’efface aussi tant que le train est dedans (on le voit passer)', () => {
    const view = make();
    view.add(piece('tunnel', 1000, 1));
    for (let i = 0; i < 30; i++) view.update(0.1, 1020, 1002, false, far);
    expect(view.moundOpacity(1000)).toBeLessThan(0.5);
    view.dispose();
  });

  it('la butte du tunnel s’efface quand la caméra y entre, et revient ensuite', () => {
    const view = make();
    view.add(piece('tunnel', 1000, 1));
    for (let i = 0; i < 30; i++) view.update(0.1, 990, 970, false, new Vector3(1016, 5, 0));
    expect(view.moundOpacity(1000)).toBeLessThan(0.4);
    for (let i = 0; i < 30; i++) view.update(0.1, 1100, 1080, false, far);
    expect(view.moundOpacity(1000)).toBe(1);
    view.dispose();
  });
});
