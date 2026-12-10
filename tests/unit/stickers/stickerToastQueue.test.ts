import { describe, expect, it } from 'vitest';
import {
  StickerToastQueue,
  TOAST_GAP,
  TOAST_SECONDS,
  type ToastChange,
} from '../../../src/stickers/StickerToastQueue';

/** Avance la file par pas de 0,1 s ; renvoie les changements, datés. */
function run(
  q: StickerToastQueue,
  seconds: number,
  allowed: (t: number) => boolean = () => true,
  quiet: (t: number) => boolean = () => true,
): { t: number; change: ToastChange }[] {
  const out: { t: number; change: ToastChange }[] = [];
  for (let i = 1; i <= Math.round(seconds * 10); i++) {
    const t = i / 10;
    const change = q.update(0.1, allowed(t), quiet(t));
    if (change) out.push({ t: Math.round(t * 10) / 10, change });
  }
  return out;
}

describe('notifications d’autocollants : une à la fois, brève, jamais par-dessus un moment', () => {
  it('rien à montrer : rien ne se passe', () => {
    expect(run(new StickerToastQueue(), 5)).toEqual([]);
  });

  it(`un à la fois, dans l’ordre, ${TOAST_SECONDS} s chacun, ${TOAST_GAP} s entre deux`, () => {
    const q = new StickerToastQueue();
    q.push(['cow', 'rain']);
    expect(run(q, 10)).toEqual([
      { t: 0.1, change: { show: 'cow' } },
      { t: 2.1, change: { hide: 'cow' } },
      { t: 5.1, change: { show: 'rain' } },
      { t: 7.1, change: { hide: 'rain' } },
    ]);
    expect(q.showing).toBeNull();
  });

  it('un autocollant déjà en attente ou à l’écran n’est pas remis dans la file', () => {
    const q = new StickerToastQueue();
    q.push(['cow']);
    run(q, 0.1);
    q.push(['cow', 'cow']);
    expect(run(q, 8).filter((e) => 'show' in e.change)).toEqual([]);
  });

  it('attend la fin d’un moment d’éveil, d’un comptage ou d’une cinématique', () => {
    const q = new StickerToastQueue();
    q.push(['owl']);
    const changes = run(q, 6, undefined, (t) => t > 4);
    expect(changes[0]).toEqual({ t: 4.1, change: { show: 'owl' } });
  });

  it('jamais hors de la voie (dépôt, menu parent, fondu)', () => {
    const q = new StickerToastQueue();
    q.push(['owl']);
    expect(run(q, 3, () => false)).toEqual([]);
  });

  it('interrompu (on quitte la voie) : caché, puis remontré en premier au retour', () => {
    const q = new StickerToastQueue();
    q.push(['cow', 'rain']);
    const changes = run(q, 9, (t) => t < 1 || t > 2);
    expect(changes.slice(0, 3)).toEqual([
      { t: 0.1, change: { show: 'cow' } },
      { t: 1, change: { hide: 'cow' } },
      { t: 4, change: { show: 'cow' } },
    ]);
  });
});
