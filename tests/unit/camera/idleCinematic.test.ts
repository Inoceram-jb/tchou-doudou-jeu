import { beforeEach, describe, expect, it } from 'vitest';
import type { CameraMode } from '../../../src/camera/CameraRig';
import { IDLE_CINEMATIC_MS, IdleCinematic } from '../../../src/camera/IdleCinematic';

const LAST_PRESS = 1_000;
let idle: IdleCinematic;

beforeEach(() => {
  idle = new IdleCinematic();
});

/** Image après image : sur la voie depuis le dernier appui, puis 60 s sans rien. */
function fallAsleep(view: CameraMode): void {
  expect(idle.update(LAST_PRESS, LAST_PRESS, true, view)).toBeNull();
  expect(idle.update(LAST_PRESS + 60_000, LAST_PRESS, true, view)).toBe('cinematic');
}

describe('Veille (addendum 0.2 CAM5) : la cinématique après 60 s sans appui de J1', () => {
  it('à 60 s sans appui, la vue passe en cinématique ; pas avant, et une seule fois', () => {
    expect(IDLE_CINEMATIC_MS).toBe(60_000);
    expect(idle.update(LAST_PRESS, LAST_PRESS, true, 'cab')).toBeNull();
    expect(idle.update(LAST_PRESS + 59_999, LAST_PRESS, true, 'cab')).toBeNull();
    expect(idle.active).toBe(false);
    expect(idle.update(LAST_PRESS + 60_000, LAST_PRESS, true, 'cab')).toBe('cinematic');
    expect(idle.active).toBe(true);
    expect(idle.update(LAST_PRESS + 90_000, LAST_PRESS, true, 'cinematic')).toBeNull();
  });

  it('le premier appui rend la vue d’avant, et l’action se fait normalement', () => {
    fallAsleep('cab');
    expect(idle.wake('ACCELERATE')).toEqual({ view: 'cab', consumed: false });
    expect(idle.active).toBe(false);
    // Réveillée, la veille repart pour 60 s à compter de cet appui.
    const press = LAST_PRESS + 70_000;
    expect(idle.update(press + 59_999, press, true, 'cab')).toBeNull();
    expect(idle.update(press + 60_000, press, true, 'cab')).toBe('cinematic');
  });

  it('un appui sur Y rend seulement la vue (il ne passe pas à la suivante)', () => {
    fallAsleep('diorama');
    expect(idle.wake('CAMERA')).toEqual({ view: 'diorama', consumed: true });
  });

  it('hors veille, un appui ne change rien', () => {
    expect(idle.wake('CAMERA')).toBeNull();
    expect(idle.wake('ACCELERATE')).toBeNull();
  });

  it('déjà en cinématique (choisie avec Y) : pas de veille, rien à rendre', () => {
    expect(idle.update(LAST_PRESS + 120_000, LAST_PRESS, true, 'cinematic')).toBeNull();
    expect(idle.active).toBe(false);
    expect(idle.wake('CAMERA')).toBeNull();
  });

  it('inactive au dépôt, dans le menu parent, en fin de session ; le compte part de la reprise', () => {
    for (let t = 0; t <= 120_000; t += 1_000) {
      expect(idle.update(LAST_PRESS + t, LAST_PRESS, false, 'chase')).toBeNull();
    }
    const back = LAST_PRESS + 120_000;
    expect(idle.update(back, LAST_PRESS, true, 'chase')).toBeNull();
    expect(idle.update(back + 59_999, LAST_PRESS, true, 'chase')).toBeNull();
    expect(idle.update(back + 60_000, LAST_PRESS, true, 'chase')).toBe('cinematic');
  });

  it('interdite pendant qu’elle dure (dépôt, menu, fin de session) : la vue d’avant revient', () => {
    fallAsleep('sky');
    expect(idle.update(LAST_PRESS + 61_000, LAST_PRESS, false, 'cinematic')).toBe('sky');
    expect(idle.active).toBe(false);
    expect(idle.wake('ACCELERATE')).toBeNull();
  });

  it('avant le premier appui de J1 (conduite automatique, ?autodrive), pas de veille', () => {
    for (let t = 0; t <= 180_000; t += 1_000)
      expect(idle.update(t, null, true, 'chase')).toBeNull();
  });
});
