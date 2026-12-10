// Polices (Fredoka) : chargées par la page (`site/Site.ts`), que `main.ts` importe toujours.
import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { gameUrl, watchContextLoss } from './core/contextGuard';
import { Game } from './core/Game';
import { guardPage } from './core/pageGuards';
import { parseDebugParams } from './debug/params';

/**
 * Le jeu, chargé par `import()` (addendum 0.5 §3.1) : après « Jouer », ou tout de suite avec
 * `?jouer` ou un paramètre du jeu. Le service worker n'est enregistré qu'ici (§3.3) : un
 * visiteur qui lit la page ne télécharge pas le précache.
 */
export function startGame(playerName: string | null): void {
  const canvas = document.querySelector<HTMLCanvasElement>('#game');
  const ui = document.querySelector<HTMLDivElement>('#hud');
  if (!canvas || !ui) throw new Error('index.html : #game ou #hud introuvable');
  if (import.meta.env.PROD) registerSW({ immediate: true });

  const params = parseDebugParams(window.location.search, import.meta.env.DEV);
  if (import.meta.env.DEV && params.scene === 'gallery') {
    // Galerie des modèles (captures) : chargée à part, absente du build de production.
    void import('./debug/Gallery').then(({ startGallery }) => startGallery(canvas, params.hat));
  } else if (import.meta.env.DEV && params.scene === 'stickers') {
    // Studio de pose des autocollants (addendum 0.3 §6) : absent du build de production.
    void import('./debug/StickerStudio').then(({ startStickerStudio }) =>
      startStickerStudio(canvas),
    );
  } else if (import.meta.env.DEV && params.scene === 'padprobe') {
    // Sonde des manettes (addendum 0.2 §6) : fixtures des tests, absente du build de production.
    void import('./debug/PadProbePage').then(({ startPadProbe }) => startPadProbe(ui));
  } else if (import.meta.env.DEV && params.scene === 'sounds') {
    // Inventaire des sons (addendum 0.6 §5) : absent du build de production.
    void import('./debug/SoundsPage').then(({ startSoundsPage }) => startSoundsPage(ui));
  } else {
    const game = new Game(canvas, ui, params, playerName);
    const releasePage = guardPage(window);
    const releaseContext = watchContextLoss(canvas, document, () =>
      window.location.replace(gameUrl(window.location.href)),
    );
    game.start();
    import.meta.hot?.dispose(() => {
      releasePage();
      releaseContext();
      game.dispose();
    });
  }
}
