import { describe, expect, it } from 'vitest';
import { SESSION_END, SessionTimer, type SessionInput } from '../../../src/session/SessionTimer';

const play: SessionInput = {
  playing: true,
  timeUp: false,
  junctionPassed: false,
  stoppedAtHome: false,
};

/** Fait avancer de `seconds` par pas de 0,5 s ; renvoie les événements dans l'ordre. */
function run(timer: SessionTimer, seconds: number, input: Partial<SessionInput> = {}): string[] {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 0.5) {
    const e = timer.update(0.5, { ...play, ...input });
    if (e) events.push(e);
  }
  return events;
}

describe('SessionTimer — la fin douce (GDD §10.3), à l’échéance absolue', () => {
  it('tant que l’échéance n’est pas passée, la partie continue', () => {
    const timer = new SessionTimer();
    expect(run(timer, 3600)).toEqual([]);
    expect(timer.phase).toBe('playing');
  });

  it('échéance passée hors de la voie (dépôt, fondu) : la fin attend d’y revenir', () => {
    const timer = new SessionTimer();
    expect(run(timer, 30, { timeUp: true, playing: false })).toEqual([]);
    expect(run(timer, 0.5, { timeUp: true })).toEqual(['tired']);
  });

  it('à l’échéance : « fatigué », le prochain aiguillage mène au dépôt', () => {
    const timer = new SessionTimer();
    expect(run(timer, 0.5, { timeUp: true })).toEqual(['tired']);
    expect(timer.phase).toBe('homeward');
    expect(run(timer, 5)).toEqual([]);
    expect(run(timer, 0.5, { junctionPassed: true })).toEqual(['goHome']);
    expect(timer.phase).toBe('arriving');
  });

  it('sans aiguillage à l’horizon, on rentre quand même au bout d’un moment', () => {
    const timer = new SessionTimer();
    run(timer, 0.5, { timeUp: true });
    expect(run(timer, SESSION_END.homewardMax + 1)).toEqual(['goHome']);
  });

  it('arrivé au dépôt : il s’endort, puis l’écran calme ; une nouvelle session repart', () => {
    const timer = new SessionTimer();
    run(timer, 0.5, { timeUp: true });
    run(timer, 0.5, { junctionPassed: true });
    expect(run(timer, 3)).toEqual([]);
    expect(run(timer, 0.5, { stoppedAtHome: true })).toEqual(['asleep']);
    expect(run(timer, SESSION_END.finalDelay + 0.5)).toEqual(['final']);
    expect(timer.phase).toBe('final');
    timer.restart();
    expect(timer.phase).toBe('playing');
    expect(timer.ending).toBe(false);
    expect(run(timer, 0.5, { timeUp: true })).toEqual(['tired']);
  });

  it('rechargé verrouillé : directement sur l’écran calme', () => {
    const timer = new SessionTimer('final');
    expect(timer.phase).toBe('final');
    expect(timer.ending).toBe(true);
    expect(run(timer, 10, { timeUp: true })).toEqual([]);
  });
});
