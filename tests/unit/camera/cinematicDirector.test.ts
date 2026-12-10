import { beforeEach, describe, expect, it } from 'vitest';
import type { RigInput } from '../../../src/camera/CameraRig';
import type { Vec3 } from '../../../src/camera/ChaseCamera';
import {
  CINEMATIC,
  CinematicDirector,
  type ShotKind,
  type SightBlocked,
} from '../../../src/camera/CinematicDirector';
import { createRng } from '../../../src/core/Rng';
import { lineSegment } from '../../../src/track/segments';
import { TrackPath } from '../../../src/track/TrackPath';

const STEP = 1 / 60;
/** Vitesse du train (m/s) : il avance le long de +x, voie droite en z = 0. */
const SPEED = 8;
let path: TrackPath;
let ground: (x: number, z: number) => number;

function input(frontS: number, over: Partial<RigInput> = {}): RigInput {
  return {
    dt: STEP,
    path,
    frontS,
    tailS: frontS - 17,
    reversing: false,
    raised: false,
    loco: { x: frontS - 2.2, y: 0, z: 0, heading: 0, pitch: 0, centerS: frontS - 2.2 },
    cab: [-1.2, 2.4],
    groundAt: (x, z) => ground(x, z),
    ...over,
  };
}

interface Frame {
  readonly t: number;
  readonly frontS: number;
  readonly shot: ShotKind;
  readonly position: Vec3;
  readonly target: Vec3;
}

/** Fait tourner le réalisateur `seconds` secondes, train à `SPEED` ; une image par pas. */
function film(
  director: CinematicDirector,
  seconds: number,
  over: (t: number) => Partial<RigInput> = () => ({}),
  startS = 100,
): Frame[] {
  const frames: Frame[] = [];
  for (let i = 0; i * STEP < seconds; i++) {
    const t = i * STEP;
    const frontS = startS + SPEED * t;
    director.update(input(frontS, over(t)));
    frames.push({
      t,
      frontS,
      shot: director.shot,
      position: { ...director.position },
      target: { ...director.target },
    });
  }
  return frames;
}

/** Les plans successifs : type, début, fin (s). */
function shots(frames: readonly Frame[]): { shot: ShotKind; from: number; to: number }[] {
  const out: { shot: ShotKind; from: number; to: number }[] = [];
  for (const f of frames) {
    const last = out.at(-1);
    if (last && last.shot === f.shot) last.to = f.t;
    else out.push({ shot: f.shot, from: f.t, to: f.t });
  }
  return out;
}

/** Angle (degrés) en `eye` entre la visée (`target`) et le point `p`. */
function angleDegrees(eye: Vec3, target: Vec3, p: Vec3): number {
  const a = { x: target.x - eye.x, y: target.y - eye.y, z: target.z - eye.z };
  const b = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
  const dot = a.x * b.x + a.y * b.y + a.z * b.z;
  return (Math.acos(dot / (Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z))) * 180) / Math.PI;
}

const director = (seed = 7, blocked?: SightBlocked) =>
  new CinematicDirector(createRng(seed).fork('cinematic'), blocked);

beforeEach(() => {
  path = new TrackPath();
  path.append(lineSegment({ x: 0, z: 0, heading: 0 }, 20_000));
  ground = () => 0;
});

describe('CinematicDirector — un mélange de plans (addendum 0.2 CAM3)', () => {
  it('déterministe : même graine, mêmes plans ; autre graine, autres plans', () => {
    const a = film(director(7), 120);
    const b = film(director(7), 120);
    expect(b).toEqual(a);
    const c = film(director(8), 120);
    expect(c.map((f) => f.position)).not.toEqual(a.map((f) => f.position));
  });

  it('coupe franche toutes les 6 à 10 s, jamais deux fois le même plan de suite', () => {
    const list = shots(film(director(), 400));
    // Le dernier plan est coupé par la fin du film.
    for (const s of list.slice(0, -1)) {
      expect(s.to - s.from + STEP, s.shot).toBeGreaterThanOrEqual(6 - 1e-6);
      expect(s.to - s.from + STEP, s.shot).toBeLessThanOrEqual(10 + STEP);
    }
    for (let i = 1; i < list.length; i++) expect(list[i]!.shot).not.toBe(list[i - 1]!.shot);
    const kinds = new Set(list.map((s) => s.shot));
    expect([...kinds].sort()).toEqual(['fixed', 'flyover', 'travelling']);
  });

  it('chaque coupe est franche : la caméra saute d’un coup', () => {
    const frames = film(director(), 120);
    for (let i = 1; i < frames.length; i++) {
      const [a, b] = [frames[i - 1]!, frames[i]!];
      const jump = Math.hypot(
        b.position.x - a.position.x,
        b.position.y - a.position.y,
        b.position.z - a.position.z,
      );
      // Dans un plan, la caméra bouge peu d’une image à l’autre ; d’un plan à l’autre, elle saute.
      if (a.shot === b.shot) expect(jump).toBeLessThan(1);
      else expect(jump).toBeGreaterThan(5);
    }
  });

  it('plan fixe : 40 à 70 m devant, à 6–10 m de la voie, 2–4 m de haut ; le train passe devant', () => {
    const frames = film(director(), 400);
    const fixed = shots(frames).filter((s) => s.shot === 'fixed');
    expect(fixed.length).toBeGreaterThan(2);
    for (const s of fixed) {
      const during = frames.filter((f) => f.t >= s.from && f.t <= s.to);
      const first = during[0]!;
      const eye = first.position;
      expect(eye.x - first.frontS).toBeGreaterThanOrEqual(40 - SPEED * STEP);
      expect(eye.x - first.frontS).toBeLessThanOrEqual(70);
      expect(Math.abs(eye.z)).toBeGreaterThanOrEqual(6);
      expect(Math.abs(eye.z)).toBeLessThanOrEqual(10);
      expect(eye.y).toBeGreaterThanOrEqual(2);
      expect(eye.y).toBeLessThanOrEqual(4);
      // La caméra ne bouge pas, elle suit la loco du regard.
      for (const f of during) {
        expect(f.position).toEqual(eye);
        expect(f.target.x).toBeCloseTo(f.frontS - 2.2, 6);
      }
    }
  });

  it('travelling : à côté du train, un peu en avant, et il avance avec lui', () => {
    const frames = film(director(), 400);
    const moving = frames.filter((f) => f.shot === 'travelling');
    expect(moving.length).toBeGreaterThan(0);
    for (const f of moving) {
      expect(f.position.x - f.frontS).toBeGreaterThan(0);
      expect(f.position.x - f.frontS).toBeLessThan(10);
      expect(Math.abs(f.position.z)).toBeGreaterThan(2);
      expect(Math.abs(f.position.z)).toBeLessThan(CINEMATIC.travelling.side + 0.01);
      expect(f.target.x).toBeLessThan(f.frontS);
    }
  });

  it('survol : orbite lente à 25–35 m autour de la loco', () => {
    const frames = film(director(), 400);
    const fly = frames.filter((f) => f.shot === 'flyover');
    expect(fly.length).toBeGreaterThan(0);
    for (const f of fly) {
      const r = Math.hypot(f.position.x - (f.frontS - 2.2), f.position.z);
      expect(r).toBeGreaterThanOrEqual(25 - 1e-6);
      expect(r).toBeLessThanOrEqual(35 + 1e-6);
    }
    // Lente : moins de 0,2 rad par seconde autour de la loco.
    for (let i = 60; i < fly.length; i++) {
      const [a, b] = [fly[i - 60]!, fly[i]!];
      if (Math.abs(b.t - a.t - 1) > 1e-6) continue;
      const bearing = (f: Frame) => Math.atan2(f.position.z, f.position.x - (f.frontS - 2.2));
      const d = Math.abs(
        Math.atan2(Math.sin(bearing(b) - bearing(a)), Math.cos(bearing(b) - bearing(a))),
      );
      expect(d).toBeLessThan(0.2);
    }
  });
});

describe('Garde-sol et ligne de vue', () => {
  it('jamais sous le relief : toujours au moins la garde au-dessus du sol', () => {
    ground = (x, z) => (Math.abs(z) < 3 ? 0 : 3 + 3 * Math.sin(x / 9) * Math.cos(z / 6));
    for (const f of film(director(), 400)) {
      const floor = ground(f.position.x, f.position.z) + CINEMATIC.clearance;
      expect(f.position.y, f.shot).toBeGreaterThanOrEqual(floor - 1e-6);
    }
  });

  it('un relief qui masque la loco : plan fixe refusé (les autres plans restent)', () => {
    // Un talus de 10 m entre 4,5 et 5,5 m de chaque côté de la voie.
    ground = (_x, z) => (Math.abs(z) >= 4.5 && Math.abs(z) <= 5.5 ? 10 : 0);
    const kinds = new Set(shots(film(director(), 400)).map((s) => s.shot));
    expect(kinds.has('fixed')).toBe(false);
    expect(kinds.has('travelling')).toBe(true);
    expect(kinds.has('flyover')).toBe(true);
  });

  it('un obstacle du décor qui masque la loco : plan fixe refusé de ce côté', () => {
    // Des arbres partout à droite de la voie (z > 0) : les plans fixes passent à gauche.
    const blocked: SightBlocked = (eye) => eye.z > 0;
    const frames = film(director(7, blocked), 400);
    const fixed = frames.filter((f) => f.shot === 'fixed');
    expect(fixed.length).toBeGreaterThan(0);
    for (const f of fixed) expect(f.position.z).toBeLessThan(0);
    // Masqué des deux côtés : plus de plan fixe du tout.
    const none = film(
      director(7, () => true),
      400,
    );
    expect(none.some((f) => f.shot === 'fixed')).toBe(false);
  });
});

describe('Aiguillage et reprise', () => {
  it('à l’approche d’un aiguillage : plan relevé tant que la hausse dure, puis un autre plan', () => {
    const raisedFrom = 20;
    const raisedTo = 45;
    const frames = film(director(), 60, (t) => ({ raised: t >= raisedFrom && t < raisedTo }));
    for (const f of frames) {
      if (f.t >= raisedFrom && f.t < raisedTo) {
        expect(f.shot).toBe('junction');
        // Relevé : haut au-dessus de la voie, il regarde devant le train (les deux branches).
        expect(f.position.y).toBeGreaterThan(12);
        expect(f.position.x).toBeLessThan(f.frontS);
        expect(f.target.x).toBeGreaterThan(f.frontS + 10);
        // Et la loco reste dans le champ : à moins de 18° de l’axe (demi-ouverture : 22,5°).
        const loco = { x: f.frontS - 2.2, y: CINEMATIC.aim, z: 0 };
        expect(angleDegrees(f.position, f.target, loco)).toBeLessThan(18);
      } else {
        expect(f.shot).not.toBe('junction');
      }
    }
  });

  it('restart : la prochaine image ouvre un nouveau plan, pour toute sa durée', () => {
    // Sans reprise, le premier plan (6 à 10 s) finirait moins de 5 s plus tard.
    const d = director();
    film(d, 5);
    d.restart();
    const after = shots(film(d, 30, () => ({}), 100 + SPEED * 5));
    expect(after[0]!.to - after[0]!.from + STEP).toBeGreaterThanOrEqual(6 - 1e-6);
  });

  it('en marche arrière, le plan fixe est posé dans le sens du mouvement', () => {
    const frames: Frame[] = [];
    const d = director();
    for (let i = 0; i * STEP < 400; i++) {
      const t = i * STEP;
      const frontS = 4000 - SPEED * t;
      d.update(input(frontS, { reversing: true }));
      frames.push({
        t,
        frontS,
        shot: d.shot,
        position: { ...d.position },
        target: { ...d.target },
      });
    }
    const fixed = frames.filter((f) => f.shot === 'fixed');
    expect(fixed.length).toBeGreaterThan(0);
    const first = fixed[0]!;
    // Devant la queue du train (frontS − 17), dans le sens de la marche (−x).
    expect(first.position.x).toBeLessThan(first.frontS - 17 - 39);
  });
});
