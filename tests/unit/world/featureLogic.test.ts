import { describe, expect, it } from 'vitest';
import {
  BARRIER_CLOSE_AHEAD,
  barrierClosed,
  cameraInMound,
  TUNNEL_MOUND,
} from '../../../src/world/featureLogic';

describe('Passage à niveau : les barrières se baissent à l’approche du train', () => {
  const start = 500;
  const length = 8;
  it('ouvertes quand le train est loin, devant comme derrière', () => {
    expect(barrierClosed(start - BARRIER_CLOSE_AHEAD - 1, start - 80, start, length, false)).toBe(
      false,
    );
    expect(barrierClosed(start + 200, start + 180, start, length, false)).toBe(false);
  });
  it('baissées pendant l’approche et tant que le dernier wagon n’est pas passé', () => {
    expect(barrierClosed(start - BARRIER_CLOSE_AHEAD + 1, start - 60, start, length, false)).toBe(
      true,
    );
    expect(barrierClosed(start + 10, start - 8, start, length, false)).toBe(true);
    expect(barrierClosed(start + 25, start + length + 1, start, length, false)).toBe(true);
  });
  it('se relèvent juste après le passage de la queue', () => {
    expect(barrierClosed(start + 40, start + length + 5, start, length, false)).toBe(false);
  });
  it('fonctionnent aussi en marche arrière (la queue arrive la première)', () => {
    expect(barrierClosed(start + length + 30, start + length + 12, start, length, true)).toBe(true);
    expect(barrierClosed(start - 5, start - 23, start, length, true)).toBe(false);
  });
});

describe('Tunnel : la butte s’efface quand la caméra y entre', () => {
  const length = 32;
  it('caméra au-dessus ou loin : butte visible', () => {
    expect(cameraInMound(-20, 0, 8.5, length)).toBe(false);
    expect(cameraInMound(16, 0, TUNNEL_MOUND.height + 2, length)).toBe(false);
    expect(cameraInMound(16, TUNNEL_MOUND.halfWidth + 3, 2, length)).toBe(false);
  });
  it('caméra dans le volume de la butte : effacée', () => {
    expect(cameraInMound(16, 0, 4, length)).toBe(true);
    expect(cameraInMound(-2, 1, 6, length)).toBe(true);
  });
});
