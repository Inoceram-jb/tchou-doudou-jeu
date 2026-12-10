// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TouchSource } from '../../../src/input/TouchSource';

let canvas: HTMLCanvasElement;
let whistle: HTMLElement;
let camera: HTMLElement;
let touch: TouchSource;

beforeEach(() => {
  document.body.innerHTML = `
    <canvas id="game"></canvas>
    <div data-touch="T_WHISTLE"><span class="inner"></span></div>
    <div data-touch="T_CAMERA"></div>
    <div class="menu"></div>`;
  canvas = document.querySelector('canvas')!;
  canvas.getBoundingClientRect = () => new DOMRect(0, 0, 200, 100);
  whistle = document.querySelector('.inner')!;
  camera = document.querySelector('[data-touch="T_CAMERA"]')!;
  touch = new TouchSource(window, canvas);
});
afterEach(() => touch.dispose());

type Kind = 'pointerdown' | 'pointerup' | 'pointercancel';
function finger(el: Element, type: Kind, id = 1, at = { x: 0, y: 0 }, pointerType = 'touch'): void {
  el.dispatchEvent(
    new PointerEvent(type, {
      pointerType,
      pointerId: id,
      bubbles: true,
      clientX: at.x,
      clientY: at.y,
    }),
  );
}
const down = () => [...touch.snapshot()].sort();

describe('TouchSource (addendum 0.8 §3) : le doigt, appareil de J1', () => {
  it('un doigt posé sur une commande l’enfonce jusqu’à ce qu’il se lève', () => {
    finger(whistle, 'pointerdown');
    expect(down()).toEqual(['T_WHISTLE']);
    expect(down()).toEqual(['T_WHISTLE']);
    finger(whistle, 'pointerup');
    expect(down()).toEqual([]);
  });

  it('le levier appuie sur un contrôle le temps d’un pas', () => {
    touch.tap('T_ACCELERATE');
    expect(down()).toEqual(['T_ACCELERATE']);
    expect(down()).toEqual([]);
  });

  it('un toucher très bref (entre deux pas) reste visible pendant un pas', () => {
    finger(whistle, 'pointerdown');
    finger(whistle, 'pointerup');
    expect(down()).toEqual(['T_WHISTLE']);
    expect(down()).toEqual([]);
  });

  it('plusieurs doigts : chacun son contrôle ; un doigt levé n’en relâche pas un autre', () => {
    finger(whistle, 'pointerdown', 1);
    finger(camera, 'pointerdown', 2);
    finger(whistle, 'pointerdown', 3);
    expect(down()).toEqual(['T_CAMERA', 'T_WHISTLE']);
    finger(whistle, 'pointerup', 1);
    expect(down()).toEqual(['T_CAMERA', 'T_WHISTLE']);
    finger(camera, 'pointercancel', 2);
    finger(whistle, 'pointerup', 3);
    expect(down()).toEqual([]);
  });

  it('écran verrouillé ou appel (page cachée, aucun doigt levé) : plus rien d’enfoncé au retour', () => {
    finger(whistle, 'pointerdown', 1);
    finger(camera, 'pointerdown', 2);
    expect(down()).toEqual(['T_CAMERA', 'T_WHISTLE']);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    expect(down()).toEqual([]);
  });

  it('un doigt posé sur le monde avant le verrouillage ne devient pas un toucher au retour', () => {
    const gestures = () => touch.takeGestures([]).map((g) => g.kind);
    finger(canvas, 'pointerdown', 4);
    finger(canvas, 'pointerup', 4);
    expect(gestures()).toEqual(['tap']);
    finger(canvas, 'pointerdown', 5);
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    finger(canvas, 'pointerup', 5);
    expect(gestures()).toEqual([]);
  });

  it('la souris n’est pas un doigt (le copilote garde ses clics)', () => {
    finger(whistle, 'pointerdown', 1, { x: 0, y: 0 }, 'mouse');
    finger(canvas, 'pointerdown', 1, { x: 0, y: 0 }, 'mouse');
    expect(down()).toEqual([]);
    expect(touch.take([])).toEqual([]);
    expect(touch.takeActivity()).toBe(false);
  });

  it('un doigt posé sur le monde le touche, en coordonnées de l’écran (−1 à 1)', () => {
    finger(canvas, 'pointerdown', 1, { x: 150, y: 25 });
    expect(touch.take([])).toEqual([{ x: 0.5, y: 0.5, pixelX: 0.01, pixelY: 0.02 }]);
    expect(touch.take([])).toEqual([]);
    expect(down()).toEqual([]);
  });

  it('ailleurs (menu parent…) : ni commande, ni monde, mais c’est un toucher', () => {
    finger(document.querySelector('.menu')!, 'pointerdown');
    expect(down()).toEqual([]);
    expect(touch.take([])).toEqual([]);
    expect(touch.takeActivity()).toBe(true);
    expect(touch.takeActivity()).toBe(false);
  });
});
