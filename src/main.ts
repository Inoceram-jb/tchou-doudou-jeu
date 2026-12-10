import { startsGameDirectly } from './site/launch';
import { showSite } from './site/Site';

/**
 * Aiguillage (addendum 0.5 §3) : la page d'accueil, sans Three.js, ou le jeu tout de suite
 * (`?jouer`, paramètres du jeu). Le jeu est un module à part, chargé par `import()`.
 */
const loadGame = (): Promise<typeof import('./game')> => import('./game');

if (startsGameDirectly(window.location.search)) {
  void loadGame().then(({ startGame }) => startGame(null));
} else {
  showSite(document.body, loadGame);
}
