import { describe, expect, it } from 'vitest';
import type { Action, ActionEvent } from '../../../src/input/actions';
import type { SessionRecord } from '../../../src/save/schema';
import { SessionClock } from '../../../src/session/SessionClock';
import {
  FADE_SECONDS,
  SessionStateMachine,
  type InputRoute,
} from '../../../src/session/SessionStateMachine';
import { SESSION_END } from '../../../src/session/SessionTimer';

type Press = Pick<ActionEvent, 'action' | 'phase' | 'slot' | 'device'>;
const MIN = 60_000;
const noop = (): void => undefined;

function press(action: Action, slot: 'P1' | 'P2' = 'P1', device: Press['device'] = 'pad0'): Press {
  return { action, phase: 'press', slot, device };
}

/** Machine sur une horloge manuelle (`env.now`, ms) ; session de `minutes`. */
function machine(minutes = 1, record: SessionRecord = { state: 'idle' }) {
  const menu = { open: false };
  const env = { now: 0 };
  const clock = new SessionClock({
    record,
    durationMs: minutes * MIN,
    autoUnlock: 'never',
    now: () => env.now,
    persist: noop,
  });
  return { m: new SessionStateMachine(clock, () => menu.open), menu, env };
}

/** Fait avancer la fin douce de `seconds` par pas de 0,5 s ; renvoie ses événements. */
function play(
  m: SessionStateMachine,
  seconds: number,
  input: { junctionPassed?: boolean; stoppedAtHome?: boolean } = {},
): string[] {
  const events: string[] = [];
  for (let t = 0; t < seconds; t += 0.5) {
    const e = m.updateSession(0.5, {
      junctionPassed: input.junctionPassed ?? false,
      stoppedAtHome: input.stoppedAtHome ?? false,
    });
    if (e) events.push(e);
  }
  return events;
}

/** Les routes des actions types de J1 et J2, dans l'état courant. */
function routes(m: SessionStateMachine): Record<string, InputRoute> {
  return {
    p1Accelerate: m.route(press('ACCELERATE')),
    p1Whistle: m.route(press('WHISTLE')),
    p2Balloon: m.route(press('COPILOT_BALLOON', 'P2', 'numpad')),
  };
}

describe('SessionStateMachine — états de la partie (addendum 0.1.1 §3)', () => {
  it('au départ : sur la voie, en jeu, sans surcouche', () => {
    const { m } = machine();
    expect(m.state).toBe('PLAYING');
    expect(m.screen).toBe('world');
    expect(m.overlay).toBeNull();
    expect(m.worldPaused).toBe(false);
    expect(m.interactive).toBe(true);
  });

  it('dépôt sans fondu (écran titre) : DEPOT tout de suite', () => {
    const { m } = machine();
    let covered = 0;
    m.goTo('depot', false, () => covered++);
    expect(m.state).toBe('DEPOT');
    expect(covered).toBe(1);
    expect(m.worldPaused).toBe(true);
    expect(m.interactive).toBe(false);
  });

  it('fondu : FADING, puis l’écran change une fois couvert, une seule fois', () => {
    const { m } = machine();
    const seen: string[] = [];
    m.goTo('depot', true, () => seen.push(m.state));
    expect(m.overlay).toBe('FADING');
    expect(m.state).toBe('PLAYING');
    expect(m.interactive).toBe(false);
    expect(m.updateFade(FADE_SECONDS / 2)).toBe(false);
    expect(m.updateFade(FADE_SECONDS / 2 + 0.01)).toBe(true);
    expect(seen).toEqual(['DEPOT']);
    expect(m.overlay).toBeNull();
    expect(m.updateFade(1)).toBe(false);
    expect(seen).toHaveLength(1);
  });

  it('sortie du dépôt : retour sur la voie après le fondu', () => {
    const { m } = machine();
    m.goTo('depot', false, noop);
    m.goTo('world', true, noop);
    m.updateFade(FADE_SECONDS);
    expect(m.state).toBe('PLAYING');
    expect(m.worldPaused).toBe(false);
  });

  it('menu parent : il se bascule dans tout état, à l’appui seulement', () => {
    const { m } = machine();
    expect(m.route(press('PARENT_MENU'))).toBe('menuToggle');
    expect(m.route({ ...press('PARENT_MENU'), phase: 'repeat' })).toBe('ignore');
    m.goTo('depot', true, noop);
    expect(m.route(press('PARENT_MENU', 'P2', 'keyboard'))).toBe('menuToggle');
  });

  it('menu parent ouvert : la manette le parcourt, le reste est ignoré, le monde est figé', () => {
    const { m, menu } = machine();
    menu.open = true;
    expect(m.overlay).toBe('PARENT_MENU');
    expect(m.worldPaused).toBe(true);
    expect(m.interactive).toBe(false);
    expect(m.route(press('ACCELERATE'))).toBe('menuNavigate');
    expect(m.route({ ...press('ACCELERATE'), phase: 'repeat' })).toBe('ignore');
    expect(m.route(press('ACCELERATE', 'P1', 'keyboard'))).toBe('ignore');
    menu.open = false;
    expect(m.route(press('ACCELERATE'))).toBe('drive');
  });

  it('le menu parent passe devant le fondu', () => {
    const { m, menu } = machine();
    m.goTo('depot', true, noop);
    menu.open = true;
    expect(m.overlay).toBe('PARENT_MENU');
    expect(m.route(press('WHISTLE'))).toBe('menuNavigate');
  });

  it('pendant le fondu : toute action est ignorée (sauf le menu parent)', () => {
    const { m } = machine();
    m.goTo('depot', true, noop);
    expect(routes(m)).toEqual({ p1Accelerate: 'ignore', p1Whistle: 'ignore', p2Balloon: 'ignore' });
  });

  it('en jeu : J1 conduit, J2 fait la magie (à l’appui seulement)', () => {
    const { m } = machine();
    expect(routes(m)).toEqual({ p1Accelerate: 'drive', p1Whistle: 'drive', p2Balloon: 'copilot' });
    expect(m.route({ ...press('ACCELERATE'), phase: 'repeat' })).toBe('drive');
    expect(m.route({ ...press('COPILOT_BALLOON', 'P2'), phase: 'repeat' })).toBe('ignore');
  });

  it('au dépôt : J1 compose son train, J2 ne fait rien', () => {
    const { m } = machine();
    m.goTo('depot', false, noop);
    expect(routes(m)).toEqual({ p1Accelerate: 'depot', p1Whistle: 'depot', p2Balloon: 'ignore' });
    expect(m.route({ ...press('ACCELERATE'), phase: 'repeat' })).toBe('depot');
  });

  it('échéance au dépôt : il faut en sortir (sauf sous le menu parent) ; la fin attend la voie', () => {
    const { m, env, menu } = machine(1);
    m.clock.begin();
    m.goTo('depot', false, noop);
    expect(m.leaveDepotNow).toBe(false);
    env.now = MIN;
    expect(m.leaveDepotNow).toBe(true);
    menu.open = true;
    expect(m.leaveDepotNow).toBe(false);
    menu.open = false;
    expect(play(m, 5)).toEqual([]);
    m.goTo('world', true, noop);
    expect(m.leaveDepotNow).toBe(false);
    expect(play(m, 0.5)).toEqual([]);
    m.updateFade(FADE_SECONDS);
    expect(play(m, 0.5)).toEqual(['tired']);
  });

  it('fin de session : ENDING, SLEEPING puis LOCKED ; tout appui appelle un adulte', () => {
    const { m, env } = machine(1);
    m.clock.begin();
    expect(play(m, 30)).toEqual([]);
    env.now = MIN;
    expect(play(m, 0.5)).toEqual(['tired']);
    expect(m.state).toBe('ENDING');
    expect(m.ending).toBe(true);
    expect(routes(m)).toEqual({ p1Accelerate: 'drive', p1Whistle: 'drive', p2Balloon: 'ignore' });
    // Le dépôt n'ouvre plus : on ne pourrait pas en sortir avant la nuit.
    expect(m.route(press('DEPOT'))).toBe('ignore');

    expect(play(m, 0.5, { junctionPassed: true })).toEqual(['goHome']);
    expect(m.phase).toBe('arriving');
    expect(play(m, 0.5, { stoppedAtHome: true })).toEqual(['asleep']);
    m.clock.lock();
    expect(m.state).toBe('SLEEPING');
    expect(routes(m)).toEqual({ p1Accelerate: 'ignore', p1Whistle: 'ignore', p2Balloon: 'ignore' });

    expect(play(m, SESSION_END.finalDelay)).toEqual(['final']);
    expect(m.state).toBe('LOCKED');
    expect(routes(m)).toEqual({
      p1Accelerate: 'callAdult',
      p1Whistle: 'callAdult',
      p2Balloon: 'callAdult',
    });
    expect(m.route({ ...press('ACCELERATE'), phase: 'repeat' })).toBe('ignore');
    expect(m.route(press('PARENT_MENU'))).toBe('menuToggle');
  });

  it('veille (addendum 0.2 CAM5) : permise en jeu sur la voie seulement', () => {
    const { m, env, menu } = machine(1);
    expect(m.idleAllowed).toBe(true);
    menu.open = true;
    expect(m.idleAllowed).toBe(false);
    menu.open = false;
    m.goTo('depot', false, noop);
    expect(m.idleAllowed).toBe(false);
    m.goTo('world', true, noop);
    expect(m.idleAllowed).toBe(false); // pendant le fondu
    m.updateFade(FADE_SECONDS + 0.01);
    expect(m.idleAllowed).toBe(true);
    // Fin de session : le train rentre, dort, puis l'écran calme.
    m.clock.begin();
    env.now = MIN;
    play(m, 0.5);
    expect(m.state).toBe('ENDING');
    expect(m.idleAllowed).toBe(false);
  });

  it('verrou levé : l’écran calme, A de J1 relance une session', () => {
    const { m } = machine(1, { state: 'locked', since: 0 });
    expect(m.state).toBe('LOCKED');
    expect(m.screen).toBe('world');
    m.clock.unlock();
    expect(m.state).toBe('FINAL');
    expect(routes(m)).toEqual({
      p1Accelerate: 'restart',
      p1Whistle: 'ignore',
      p2Balloon: 'ignore',
    });
    expect(m.route(press('ACCELERATE', 'P2', 'pad1'))).toBe('ignore');
    m.restart();
    expect(m.state).toBe('PLAYING');
    expect(m.ending).toBe(false);
  });

  it('le gros A pulse : loco à choisir, avant le départ, écran calme déverrouillé seulement', () => {
    const { m } = machine(1, { state: 'locked', since: 0 });
    expect(m.startVisible(false, false)).toBe(false);
    m.clock.unlock();
    expect(m.startVisible(false, true)).toBe(true);
    m.restart();
    expect(m.startVisible(false, false)).toBe(true);
    expect(m.startVisible(false, true)).toBe(false);
    m.goTo('depot', false, noop);
    expect(m.startVisible(true, true)).toBe(true);
    expect(m.startVisible(false, false)).toBe(false);
  });

  it('rappel « Ctrl + P » : à la remise jusqu’au premier départ, et tant que c’est verrouillé', () => {
    const { m, menu } = machine();
    m.goTo('depot', false, noop);
    expect(m.parentHintVisible).toBe(true);
    menu.open = true;
    expect(m.parentHintVisible).toBe(false);
    menu.open = false;
    m.goTo('world', true, noop);
    expect(m.parentHintVisible).toBe(true);
    m.updateFade(FADE_SECONDS);
    expect(m.parentHintVisible).toBe(false);
    // Retour à la remise : plus de rappel.
    m.goTo('depot', false, noop);
    expect(m.parentHintVisible).toBe(false);
    // Rechargé verrouillé (F5) : dès le départ, jusqu'à la levée du verrou ; sous le menu, non.
    const locked = machine(1, { state: 'locked', since: 0 });
    expect(locked.m.parentHintVisible).toBe(true);
    locked.menu.open = true;
    expect(locked.m.parentHintVisible).toBe(false);
    locked.menu.open = false;
    locked.m.clock.unlock();
    expect(locked.m.parentHintVisible).toBe(false);
    // Relance au dépôt après le verrou : ce n'est plus le lancement.
    locked.m.restart();
    locked.m.goTo('depot', false, noop);
    expect(locked.m.parentHintVisible).toBe(false);
  });

  it('nouveau minuteur (menu parent) : le compte repart de zéro', () => {
    const { m, env } = machine(1);
    m.clock.begin();
    env.now = 50_000;
    m.setMinutes(2);
    env.now = 50_000 + 2 * MIN - 1;
    expect(play(m, 0.5)).toEqual([]);
    env.now = 50_000 + 2 * MIN;
    expect(play(m, 0.5)).toEqual(['tired']);
  });
});
