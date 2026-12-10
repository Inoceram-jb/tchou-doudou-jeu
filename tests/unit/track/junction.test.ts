import { beforeEach, describe, expect, it } from 'vitest';
import {
  JunctionController,
  approachDistance,
  lockDistance,
  type JunctionEvent,
  type Side,
} from '../../../src/track/Junction';

const S = 1000; // abscisse de la pointe
let events: JunctionEvent[];
let ctrl: JunctionController;
const emit = (e: JunctionEvent): void => {
  events.push(e);
};
const colors = { left: 'sky', right: 'sun' } as const;

function make(defaultSide: Side = 'left'): JunctionController {
  return new JunctionController({ id: 3, s: S, colors }, defaultSide);
}

/** Avance le train de `from` à `to` à vitesse constante. */
function drive(from: number, to: number, speed: number): void {
  const dir = Math.sign(to - from);
  for (let s = from; dir > 0 ? s <= to : s >= to; s += (dir * Math.abs(speed)) / 60) {
    ctrl.update(s, speed, emit);
  }
}

const types = () => events.map((e) => e.type);

beforeEach(() => {
  events = [];
  ctrl = make();
});

describe('Distances d’approche et de verrouillage (GDD §5.4)', () => {
  it('approche ≈ 6 s avant la pointe, bornée à [25, 90] m', () => {
    expect(approachDistance(8)).toBeCloseTo(48);
    expect(approachDistance(1)).toBe(25);
    expect(approachDistance(20)).toBe(90);
  });

  it('verrou ≈ 1 s avant la pointe, au moins 4 m', () => {
    expect(lockDistance(13)).toBeCloseTo(13);
    expect(lockDistance(0)).toBe(4);
  });
});

describe('JunctionController — choisir sa voie', () => {
  it('rien ne se passe loin de l’aiguillage ; la croix y est inactive', () => {
    drive(800, 940, 8);
    expect(ctrl.phase).toBe('upcoming');
    expect(ctrl.select('right', emit)).toBe(false);
    expect(events).toEqual([]);
  });

  it('l’approche commence à ≈ 6 s, avec la direction par défaut', () => {
    drive(900, S - 47, 8);
    expect(ctrl.phase).toBe('approaching');
    expect(events[0]).toEqual({ type: 'approach', side: 'left', color: 'sky' });
  });

  it('la dernière direction choisie est la direction par défaut', () => {
    ctrl = make('right');
    drive(900, S - 47, 8);
    expect(ctrl.selection).toBe('right');
  });

  it('pendant l’approche, l’enfant change d’avis autant qu’il veut', () => {
    drive(900, S - 40, 8);
    expect(ctrl.select('right', emit)).toBe(true);
    expect(ctrl.select('right', emit)).toBe(false);
    expect(ctrl.select('left', emit)).toBe(true);
    expect(types()).toEqual(['approach', 'select', 'select']);
    expect(events[1]).toEqual({ type: 'select', side: 'right', color: 'sun' });
  });

  it('choisir le côté déjà sélectionné est aussi un choix (la voix le confirme, une fois)', () => {
    drive(900, S - 40, 8);
    expect(ctrl.select('left', emit)).toBe(true);
    expect(ctrl.select('left', emit)).toBe(false);
    expect(events.at(-1)).toEqual({ type: 'select', side: 'left', color: 'sky' });
    drive(S - 40, S - 5, 8);
    expect(events.at(-1)).toMatchObject({ type: 'lock', announce: false });
  });

  it('se verrouille ≈ 1 s avant la pointe ; ensuite plus rien ne change', () => {
    drive(900, S - 30, 8);
    ctrl.select('right', emit);
    drive(S - 30, S - 7, 8);
    expect(ctrl.phase).toBe('locked');
    expect(events.at(-1)).toEqual({ type: 'lock', side: 'right', color: 'sun', announce: false });
    expect(ctrl.select('left', emit)).toBe(false);
    expect(ctrl.selection).toBe('right');
  });

  it('sans choix pendant l’approche, le verrou annonce la couleur appliquée', () => {
    drive(900, S - 5, 8);
    expect(events.at(-1)).toEqual({ type: 'lock', side: 'left', color: 'sky', announce: true });
  });

  it('à l’arrêt avant la pointe, pas de verrou : on peut encore changer', () => {
    drive(900, S - 10, 8);
    ctrl.update(S - 10, 0, emit);
    ctrl.update(S - 10, 0, emit);
    expect(ctrl.phase).toBe('approaching');
    expect(ctrl.select('right', emit)).toBe(true);
    drive(S - 10, S - 3.9, 1);
    expect(ctrl.phase).toBe('locked');
  });

  it('en reculant avant le verrou, l’approche s’annule mais le choix reste', () => {
    drive(900, S - 30, 8);
    ctrl.select('right', emit);
    drive(S - 30, S - 120, -3);
    expect(ctrl.phase).toBe('upcoming');
    expect(types()).toContain('leave');
    drive(S - 120, S - 40, 8);
    expect(ctrl.phase).toBe('approaching');
    expect(ctrl.selection).toBe('right');
  });

  it('signale le passage de la pointe', () => {
    drive(900, S + 2, 8);
    expect(ctrl.phase).toBe('passed');
    expect(types().at(-1)).toBe('pass');
  });
});
