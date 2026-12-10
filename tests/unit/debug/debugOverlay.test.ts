// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DebugOverlay } from '../../../src/debug/DebugOverlay';

let overlay: DebugOverlay;
const info = () => ({
  seed: 7,
  timeScale: 1,
  drawCalls: 0,
  triangles: 0,
  geometries: 0,
  textures: 0,
  pads: '',
});
const text = () => document.querySelector('.debug-overlay')!.textContent ?? '';

beforeEach(() => {
  overlay = new DebugOverlay(document.body, info, true);
});
afterEach(() => overlay.dispose());

describe('DebugOverlay : les erreurs à l’écran (iPad, iPhone : pas de console, addendum 0.8 §3)', () => {
  it('une erreur de la page et une promesse rejetée s’affichent', () => {
    window.dispatchEvent(new ErrorEvent('error', { message: 'x is undefined' }));
    const rejection = new Event('unhandledrejection') as Event & { reason?: unknown };
    rejection.reason = new Error('lecture refusée');
    window.dispatchEvent(rejection);
    overlay.frame(0.016);
    expect(text()).toContain('x is undefined');
    expect(text()).toContain('lecture refusée');
  });

  it('libéré : il n’écoute plus', () => {
    overlay.dispose();
    window.dispatchEvent(new ErrorEvent('error', { message: 'après' }));
    expect(document.querySelector('.debug-overlay')).toBeNull();
    overlay = new DebugOverlay(document.body, info, true);
    overlay.frame(0.016);
    expect(text()).not.toContain('après');
  });
});
