import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CAMERA_MODES,
  CameraRig,
  RIG,
  TRANSITION_SECONDS,
  type CameraMode,
  type RigInput,
} from '../../../src/camera/CameraRig';
import type { Vec3 } from '../../../src/camera/ChaseCamera';
import { CinematicDirector } from '../../../src/camera/CinematicDirector';
import { createRng } from '../../../src/core/Rng';
import { lineSegment } from '../../../src/track/segments';
import { TrackPath } from '../../../src/track/TrackPath';

const STEP = 1 / 60;
let path: TrackPath;
let rig: CameraRig;
let ground = 0;

function input(frontS = 100, over: Partial<RigInput> = {}): RigInput {
  return {
    dt: STEP,
    path,
    frontS,
    tailS: frontS - 17,
    reversing: false,
    raised: false,
    loco: { x: frontS - 2.2, y: 0, z: 0, heading: 0, pitch: 0, centerS: frontS - 2.2 },
    cab: [-1.2, 2.4],
    groundAt: () => ground,
    ...over,
  };
}

/** Plongée du regard (degrés, positive vers le bas). */
function pitchDegrees(o: { position: Vec3; target: Vec3 }): number {
  const horizontal = Math.hypot(o.target.x - o.position.x, o.target.z - o.position.z);
  return (Math.atan2(o.position.y - o.target.y, horizontal) * 180) / Math.PI;
}

/** Y jusqu'à la vue `mode` (en un tour au plus). */
function goTo(mode: CameraMode, r: CameraRig = rig): void {
  for (let i = 0; i < CAMERA_MODES.length && r.mode !== mode; i++) r.cycle();
  expect(r.mode).toBe(mode);
}

/** Avance de `seconds` à vitesse nulle. */
function run(seconds: number, frontS = 100, over: Partial<RigInput> = {}): void {
  for (let t = 0; t < seconds; t += STEP) rig.update(input(frontS, over));
}

beforeEach(() => {
  path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 400));
  rig = new CameraRig();
  ground = 0;
});

describe('CameraRig — Y fait défiler les vues (GDD §7, addendum 0.2 CAM4)', () => {
  it('poursuite → latérale G → latérale D → cabine → ciel → cinématique → poursuite', () => {
    expect(rig.mode).toBe('chase');
    const seen = [rig.mode];
    for (let i = 0; i < CAMERA_MODES.length; i++) seen.push(rig.cycle());
    expect(seen).toEqual(['chase', 'dioramaLeft', 'diorama', 'cab', 'sky', 'cinematic', 'chase']);
  });
});

describe('Vue de départ imposée (?view=, captures)', () => {
  it('show : la vue est affichée tout de suite, sans transition, au premier rendu', () => {
    let ref = new CameraRig();
    goTo('cab', ref);
    for (let t = 0; t < 3; t += STEP) ref.update(input());
    const settled = { ...ref.output.position };

    rig.show('cab');
    expect(rig.mode).toBe('cab');
    expect(rig.transitioning).toBe(false);
    rig.update(input());
    const p = rig.output.position;
    expect(Math.hypot(p.x - settled.x, p.y - settled.y, p.z - settled.z)).toBeLessThan(1e-6);
    ref = rig;
    expect(ref.cycle()).toBe('sky');
  });
});

describe('Chaque vue cadre le train à sa façon', () => {
  const settle = (mode: (typeof CAMERA_MODES)[number]) => {
    goTo(mode);
    run(3);
    return rig.output;
  };

  it('poursuite : derrière et au-dessus de la loco', () => {
    const o = settle('chase');
    expect(o.position.x).toBeLessThan(90);
    expect(o.position.y).toBeGreaterThan(6);
    expect(o.target.x).toBeGreaterThan(100);
  });

  it('latérale : sur le côté droit, le train défile de gauche à droite', () => {
    const o = settle('diorama');
    // Côté droit du sens de marche (cap 0 ⇒ +z), regard vers la voie.
    expect(o.position.z).toBeGreaterThan(RIG.dioramaSide - 1);
    expect(Math.abs(o.target.z)).toBeLessThan(1);
    expect(o.target.x).toBeGreaterThan(80);
    expect(o.target.x).toBeLessThan(100);
  });

  for (const mode of ['diorama', 'dioramaLeft'] as const) {
    it(`latérale ${mode} (addendum 0.2 CAM1) : à ≈ 20 m de la voie, plongée d’au moins 20°`, () => {
      const o = settle(mode);
      const horizontal = Math.hypot(o.target.x - o.position.x, o.target.z - o.position.z);
      expect(horizontal).toBeGreaterThan(19);
      expect(horizontal).toBeLessThan(22);
      expect(pitchDegrees(o)).toBeGreaterThanOrEqual(20);
      expect(pitchDegrees(o)).toBeLessThan(30);
    });
  }

  it('latérale gauche (CAM2) : symétrique de la droite par rapport à la voie', () => {
    const right = structuredClone(settle('diorama'));
    rig = new CameraRig();
    const left = settle('dioramaLeft');
    expect(left.position.z).toBeCloseTo(-right.position.z, 6);
    expect(left.position.x).toBeCloseTo(right.position.x, 6);
    expect(left.position.y).toBeCloseTo(right.position.y, 6);
    expect(left.target).toEqual(right.target);
    expect(left.fov).toBe(right.fov);
  });

  it('cabine : à la place du conducteur, regard droit devant', () => {
    const o = settle('cab');
    expect(o.position.x).toBeCloseTo(100 - 2.2 - 1.2, 1);
    expect(o.position.y).toBeCloseTo(2.4, 1);
    expect(o.target.x).toBeGreaterThan(110);
    expect(o.fov).toBeGreaterThan(rig.fovOf('chase'));
  });

  /** Angle sous l'horizontale (degrés) sous lequel l'œil voit le point (x, sol) de la voie. */
  const depression = (o: { position: Vec3 }, x: number): number =>
    (Math.atan2(o.position.y - ground, Math.abs(x - o.position.x)) * 180) / Math.PI;

  it('ciel (addendum 1.0.2) : haut, derrière la queue, regard oblique (≈ 18°)', () => {
    const o = settle('sky');
    expect(o.position.y).toBeGreaterThan(15);
    expect(o.position.y).toBeLessThan(30);
    expect(o.position.x).toBeLessThan(83); // derrière la queue (tailS = 83)
    expect(pitchDegrees(o)).toBeGreaterThan(14);
    expect(pitchDegrees(o)).toBeLessThan(22);
  });

  it('ciel : tout le train dans l’image, et l’horizon aussi', () => {
    const o = settle('sky');
    const half = o.fov / 2;
    const pitch = pitchDegrees(o);
    // L'horizon (0°) sous le bord haut, avec de la marge.
    expect(pitch - half).toBeLessThan(-5);
    // La queue et la loco entre les bords haut et bas.
    for (const x of [83, 100]) {
      expect(depression(o, x)).toBeLessThan(pitch + half - 3);
      expect(depression(o, x)).toBeGreaterThan(pitch - half);
    }
  });

  it('en marche arrière, la vue du ciel regarde dans le sens du mouvement', () => {
    goTo('sky');
    run(4, 100, { reversing: true });
    expect(rig.output.position.x).toBeGreaterThan(100); // derrière la loco, qui ferme la marche
    expect(rig.output.target.x).toBeLessThan(83);
  });
});

describe('Transition animée de 0,6 s, jamais de coupe sèche', () => {
  it('mélange l’ancienne et la nouvelle vue en douceur (ease-in-out)', () => {
    run(2);
    const from = { ...rig.output.position };
    rig.cycle(); // latérale gauche : −z
    const xs: number[] = [];
    for (let t = 0; t < TRANSITION_SECONDS + 0.2; t += STEP) {
      rig.update(input());
      xs.push(-rig.output.position.z);
    }
    // Pas de saut : chaque image bouge peu au début (ease-in).
    expect(Math.abs(xs[0]! + from.z)).toBeLessThan(0.2);
    // À mi-parcours, on est à peu près à la moitié.
    const half = xs[Math.round(TRANSITION_SECONDS / 2 / STEP)]!;
    expect(half).toBeGreaterThan(RIG.dioramaSide * 0.3);
    expect(half).toBeLessThan(RIG.dioramaSide * 0.7);
    // Puis la nouvelle vue est atteinte.
    expect(rig.transitioning).toBe(false);
    expect(xs.at(-1)!).toBeGreaterThan(RIG.dioramaSide - 1);
  });

  it('Y pendant une transition repart de la vue affichée, sans saut', () => {
    run(2);
    rig.cycle();
    run(0.3);
    const before = { ...rig.output.position };
    rig.cycle(); // cabine, en pleine transition
    rig.update(input());
    const jump = Math.hypot(
      rig.output.position.x - before.x,
      rig.output.position.y - before.y,
      rig.output.position.z - before.z,
    );
    expect(jump).toBeLessThan(0.5);
  });
});

describe('Garde-fous', () => {
  it('la caméra reste toujours au-dessus du terrain', () => {
    ground = 30; // une colline sous la vue de maquette
    goTo('diorama');
    run(3);
    expect(rig.output.position.y).toBeGreaterThanOrEqual(30 + RIG.minClearance - 1e-6);
  });

  it('pendant un aiguillage, toutes les vues s’élèvent un peu', () => {
    for (const mode of CAMERA_MODES) {
      // La cinématique a son propre plan relevé (test plus bas).
      if (mode === 'cinematic') continue;
      rig = new CameraRig();
      goTo(mode);
      run(3);
      const low = rig.output.position.y;
      run(3, 100, { raised: true });
      expect(rig.output.position.y, mode).toBeGreaterThan(low + 1);
    }
  });
});

describe('Vue cinématique (addendum 0.2 CAM3)', () => {
  let director: CinematicDirector;
  beforeEach(() => {
    director = new CinematicDirector(createRng(7).fork('cinematic'));
    rig = new CameraRig(director);
  });

  it('après la transition, la vue montre le plan du réalisateur, coupes franches comprises', () => {
    goTo('cinematic');
    run(TRANSITION_SECONDS);
    const kinds = new Set<string>();
    for (let t = 0; t < 40; t += STEP) {
      rig.update(input(100 + 8 * t));
      kinds.add(rig.shot);
      expect(rig.output.position).toEqual(director.position);
      expect(rig.output.target).toEqual(director.target);
    }
    expect(kinds.size).toBeGreaterThan(2);
  });

  it('entrer dans la cinématique ouvre un nouveau plan', () => {
    goTo('cinematic');
    run(4);
    goTo('chase');
    run(1);
    const restart = vi.spyOn(director, 'restart');
    goTo('cinematic');
    expect(restart).toHaveBeenCalledOnce();
  });

  it('pendant un aiguillage, plan relevé', () => {
    goTo('cinematic');
    run(3);
    run(1, 100, { raised: true });
    expect(rig.shot).toBe('junction');
    expect(rig.output.position.y).toBeGreaterThan(12);
  });
});

describe('select : une vue précise, avec la transition de 0,6 s (veille, CAM5)', () => {
  it('va à la vue demandée en douceur ; la vue en cours ne bouge pas', () => {
    run(2);
    expect(rig.select('sky')).toBe('sky');
    expect(rig.mode).toBe('sky');
    expect(rig.transitioning).toBe(true);
    run(TRANSITION_SECONDS + 0.1);
    expect(rig.transitioning).toBe(false);
    rig.select('sky');
    expect(rig.transitioning).toBe(false);
  });
});
