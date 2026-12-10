// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardPage } from '../../../src/core/pageGuards';

let release: () => void;

beforeEach(() => {
  document.body.innerHTML = '<canvas></canvas><div class="parent-menu"><img></div>';
  release = guardPage(window);
});
afterEach(() => release());

function fire(target: EventTarget, type: string): Event {
  const e = new Event(type, { bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
}
const interact = () => window.dispatchEvent(new Event('pointerup'));

describe('guardPage (addendum 0.8 §3) : les gestes parasites', () => {
  it('appui long : pas de menu contextuel sur le jeu, mais dans le menu parent oui', () => {
    expect(fire(document.querySelector('canvas')!, 'contextmenu').defaultPrevented).toBe(true);
    expect(fire(document.querySelector('img')!, 'contextmenu').defaultPrevented).toBe(false);
  });

  it('le jeu couvre tout l’écran, encoches comprises ; la page retrouve sa fenêtre', () => {
    release();
    document.head.innerHTML = '<meta name="viewport" content="width=device-width">';
    const meta = document.querySelector('meta')!;
    release = guardPage(window);
    expect(meta.content).toBe(
      'width=device-width, viewport-fit=cover, maximum-scale=1, user-scalable=no',
    );
    release();
    expect(meta.content).toBe('width=device-width');
    release = guardPage(window);
  });

  it('pincer (iOS) : pas de zoom', () => {
    expect(fire(document, 'gesturestart').defaultPrevented).toBe(true);
  });
});

describe('guardPage : un double appui ne zoome pas (Safari iOS)', () => {
  let now = 1000;
  beforeEach(() => {
    now = 1000;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => vi.restoreAllMocks());

  /** Un appui posé `gap` ms après le dernier doigt levé, tenu `hold` ms : sa levée est-elle annulée ? */
  const tap = (target: Element, gap: number, hold = 80): boolean => {
    now += gap;
    fire(target, 'touchstart');
    now += hold;
    return fire(target, 'touchend').defaultPrevented;
  };

  it('le second appui, reposé tout de suite, est annulé (même tenu), pas le premier', () => {
    const canvas = document.querySelector('canvas')!;
    expect(tap(canvas, 0)).toBe(false);
    expect(tap(canvas, 200, 400)).toBe(true);
  });

  it('deux appuis espacés restent deux appuis', () => {
    const canvas = document.querySelector('canvas')!;
    tap(canvas, 0);
    expect(tap(canvas, 600)).toBe(false);
  });

  it('dans le menu parent, rien n’est annulé (l’addition se tape vite)', () => {
    const img = document.querySelector('img')!;
    tap(img, 0);
    expect(tap(img, 100)).toBe(false);
  });

  it('libéré : plus rien n’est annulé', () => {
    release();
    const canvas = document.querySelector('canvas')!;
    tap(canvas, 0);
    expect(tap(canvas, 100)).toBe(false);
  });
});

describe('guardPage : « retour » reste dans le jeu', () => {
  it('au premier geste, une page de plus dans l’historique, une seule', () => {
    const before = history.length;
    interact();
    interact();
    expect(history.length).toBe(before + 1);
  });

  it('après un retour, le geste suivant la remet', () => {
    interact();
    const armed = history.length;
    window.dispatchEvent(new PopStateEvent('popstate'));
    interact();
    expect(history.length).toBe(armed + 1);
  });

  it('libéré : plus rien n’est retenu', () => {
    release();
    const before = history.length;
    interact();
    expect(history.length).toBe(before);
    expect(fire(document.querySelector('canvas')!, 'contextmenu').defaultPrevented).toBe(false);
  });
});
