import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pickZone, screenZone } from '../../../src/depot/depotPick';

describe('pickZone — ce qu’il y a sous le doigt (addendum 0.8 C)', () => {
  const zones = [
    { touch: 'a', x: 0, y: 0, hw: 0.2, hh: 0.2 },
    { touch: 'b', x: 0.3, y: 0, hw: 0.2, hh: 0.2 },
  ];

  it('le point dans une seule zone la touche ; hors de toute zone, rien', () => {
    expect(pickZone(-0.1, 0.1, zones)).toBe('a');
    expect(pickZone(0.45, 0, zones)).toBe('b');
    expect(pickZone(0, 0.5, zones)).toBeNull();
    expect(pickZone(0, 0, [])).toBeNull();
  });

  it('dans deux zones à la fois : celle dont le centre est le plus proche', () => {
    expect(pickZone(0.14, 0, zones)).toBe('a');
    expect(pickZone(0.16, 0, zones)).toBe('b');
  });
});

describe('screenZone — un objet du dépôt vu par la caméra', () => {
  function camera() {
    const c = new PerspectiveCamera(50, 2, 0.1, 100);
    c.position.set(0, 0, 10);
    c.lookAt(0, 0, 0);
    c.updateMatrixWorld();
    return c;
  }

  it('au centre de l’image, sa taille suit la distance et le format de l’écran', () => {
    const zone = screenZone(camera(), new Vector3(0, 0, 0), 1, 1, 'loco');
    const tan = Math.tan((25 * Math.PI) / 180);
    expect(zone?.x).toBeCloseTo(0);
    expect(zone?.y).toBeCloseTo(0);
    expect(zone?.hh).toBeCloseTo(1 / (10 * tan));
    expect(zone?.hw).toBeCloseTo(1 / (10 * tan * 2));
    const far = screenZone(camera(), new Vector3(0, 0, -10), 1, 1, 'loco');
    expect(far?.hh).toBeCloseTo((zone?.hh ?? 0) / 2);
  });

  it('à droite et en haut dans le monde, à droite et en haut à l’écran ; derrière, rien', () => {
    const zone = screenZone(camera(), new Vector3(2, 1, 0), 1, 1, 'wagon');
    expect(zone?.x).toBeGreaterThan(0);
    expect(zone?.y).toBeGreaterThan(0);
    expect(screenZone(camera(), new Vector3(0, 0, 20), 1, 1, 'x')).toBeNull();
  });
});
