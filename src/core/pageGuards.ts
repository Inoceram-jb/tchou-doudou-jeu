/**
 * Gestes parasites (addendum 0.8 §3) : un appui long n'ouvre pas de menu contextuel (sauf dans le
 * menu parent, pour ses photos), un pincement ne zoome pas (iOS : `gesturestart`), et « retour »
 * (bouton, glisser depuis le bord) reste dans le jeu : une page de plus dans l'historique, posée
 * au premier geste et remise au geste qui suit chaque retour. Chrome saute au retour une page
 * posée sans geste de l'utilisateur : d'où le geste. Le reste (pas de défilement, de sélection ni
 * de rebond) est en CSS (`style.css`). Le jeu couvre tout l'écran, sous l'encoche et la barre
 * d'accueil (`viewport-fit=cover`) : le HUD se tient dans les zones sûres (`touchHud.css`) ; la
 * page d'accueil garde sa fenêtre. Renvoie de quoi tout libérer.
 *
 * Double appui (retour de l'iPad et de l'iPhone, jeu installé sur l'écran d'accueil, après 0.8 D) :
 * Safari zoome sur le bloc touché deux fois de suite (le quart des boutons), malgré
 * `touch-action: none`. Dans le navigateur, il ignore `user-scalable=no` ; installé, il devrait le
 * respecter (fenêtre ci-dessous, non vérifié sur l'appareil). Parade connue, valable partout :
 * annuler la levée du second appui ; les commandes du jeu lisent les `pointer*`, déjà passés, et
 * n'y perdent rien ; seul son `click` disparaît : on épargne le menu parent (l'addition se tape
 * vite, et ses boutons écoutent `click`).
 */
const DOUBLE_TAP_MS = 400;

export function guardPage(win: Window): () => void {
  const viewport = win.document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  const pageViewport = viewport?.content ?? '';
  if (viewport) {
    viewport.content = `${pageViewport}, viewport-fit=cover, maximum-scale=1, user-scalable=no`;
  }
  let armed = false;
  let lastLift = -Infinity;
  let secondTap = false;
  const noMenu = (e: Event): void => {
    if (e.target instanceof Element && e.target.closest('.parent-menu')) return;
    e.preventDefault();
  };
  const noZoom = (e: Event): void => e.preventDefault();
  const touchDown = (): void => {
    secondTap = win.performance.now() - lastLift < DOUBLE_TAP_MS;
  };
  const touchUp = (e: Event): void => {
    lastLift = win.performance.now();
    if (!secondTap) return;
    if (e.target instanceof Element && e.target.closest('.parent-menu')) return;
    e.preventDefault();
  };
  // Non passifs : sur `document`, Safari les rend passifs par défaut (`preventDefault` ignoré).
  const active: AddEventListenerOptions = { passive: false };
  const arm = (): void => {
    if (armed) return;
    armed = true;
    win.history.pushState({ tchou: 'jeu' }, '');
  };
  const back = (): void => {
    armed = false;
  };
  win.addEventListener('contextmenu', noMenu);
  win.document.addEventListener('gesturestart', noZoom);
  win.document.addEventListener('touchstart', touchDown, active);
  win.document.addEventListener('touchend', touchUp, active);
  win.addEventListener('pointerup', arm);
  win.addEventListener('keydown', arm);
  win.addEventListener('popstate', back);
  return () => {
    if (viewport) viewport.content = pageViewport;
    win.removeEventListener('contextmenu', noMenu);
    win.document.removeEventListener('gesturestart', noZoom);
    win.document.removeEventListener('touchstart', touchDown);
    win.document.removeEventListener('touchend', touchUp);
    win.removeEventListener('pointerup', arm);
    win.removeEventListener('keydown', arm);
    win.removeEventListener('popstate', back);
  };
}
