// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gameUrl, RESTORE_WAIT_MS, watchContextLoss } from '../../../src/core/contextGuard';

let canvas: HTMLCanvasElement;
let reload: ReturnType<typeof vi.fn<() => void>>;
let release: () => void;

const setVisible = (visible: boolean): void => {
  Object.defineProperty(document, 'visibilityState', {
    value: visible ? 'visible' : 'hidden',
    configurable: true,
  });
  document.dispatchEvent(new Event('visibilitychange'));
};
const fire = (type: 'webglcontextlost' | 'webglcontextrestored'): void => {
  canvas.dispatchEvent(new Event(type));
};

beforeEach(() => {
  vi.useFakeTimers();
  canvas = document.createElement('canvas');
  reload = vi.fn<() => void>();
  setVisible(true);
  release = watchContextLoss(canvas, document, reload);
});
afterEach(() => {
  release();
  vi.useRealTimers();
});

describe('watchContextLoss (addendum 0.8 D) : contexte WebGL perdu, jamais rendu', () => {
  it('rendu à temps (le cas ordinaire, Three.js réinitialise tout) : pas de rechargement', () => {
    fire('webglcontextlost');
    vi.advanceTimersByTime(RESTORE_WAIT_MS - 1);
    fire('webglcontextrestored');
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 2);
    expect(reload).not.toHaveBeenCalled();
  });

  it('pas rendu après quelques secondes à l’écran : la page se recharge, une fois', () => {
    fire('webglcontextlost');
    vi.advanceTimersByTime(RESTORE_WAIT_MS);
    expect(reload).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 2);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('perdu en arrière-plan : on attend le retour à l’écran, puis les mêmes secondes', () => {
    setVisible(false);
    fire('webglcontextlost');
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 10);
    expect(reload).not.toHaveBeenCalled();
    setVisible(true);
    vi.advanceTimersByTime(RESTORE_WAIT_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('caché pendant l’attente : le compte repart au retour', () => {
    fire('webglcontextlost');
    vi.advanceTimersByTime(RESTORE_WAIT_MS - 1);
    setVisible(false);
    vi.advanceTimersByTime(RESTORE_WAIT_MS);
    setVisible(true);
    vi.advanceTimersByTime(RESTORE_WAIT_MS - 1);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('libéré : plus rien', () => {
    release();
    fire('webglcontextlost');
    vi.advanceTimersByTime(RESTORE_WAIT_MS * 2);
    expect(reload).not.toHaveBeenCalled();
  });
});

describe('gameUrl : le rechargement rouvre le jeu, jamais la page d’accueil', () => {
  it('lancé depuis la page (« Jouer », adresse nue) : `?jouer` ajouté', () => {
    expect(gameUrl('https://tchou.fr/')).toBe('https://tchou.fr/?jouer');
    // `?lang` (addendum 1.0) est gardé.
    expect(gameUrl('https://tchou.fr/?lang=en')).toBe('https://tchou.fr/?jouer&lang=en');
  });

  it('application installée ou paramètre du jeu : la même adresse', () => {
    expect(gameUrl('https://tchou.fr/?jouer')).toBe('https://tchou.fr/?jouer');
    expect(gameUrl('http://localhost:5173/?debug&seed=7')).toBe(
      'http://localhost:5173/?debug&seed=7',
    );
  });
});
