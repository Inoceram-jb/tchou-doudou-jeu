import { startsGameDirectly } from '../site/launch';

/** Délai laissé au navigateur pour rendre le contexte, page à l'écran. */
export const RESTORE_WAIT_MS = 3000;

/**
 * Contexte WebGL perdu (addendum 0.8 D : écran verrouillé, appel, mémoire reprise en
 * arrière-plan). D'ordinaire le navigateur le rend et Three.js réinitialise tout (e2e
 * `resume.spec.ts`) ; s'il ne le rend pas après `wait` ms passées à l'écran, l'image resterait
 * figée : `reload` (une fois). La sauvegarde est écrite quand la page se cache (`SaveStore`).
 * Renvoie de quoi tout libérer.
 */
export function watchContextLoss(
  canvas: HTMLCanvasElement,
  doc: Document,
  reload: () => void,
  wait = RESTORE_WAIT_MS,
): () => void {
  let lost = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = (): void => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const arm = (): void => {
    stop();
    if (lost && doc.visibilityState === 'visible') timer = setTimeout(reload, wait);
  };
  const onLost = (): void => {
    lost = true;
    arm();
  };
  const onRestored = (): void => {
    lost = false;
    stop();
  };
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  doc.addEventListener('visibilitychange', arm);
  return () => {
    stop();
    canvas.removeEventListener('webglcontextlost', onLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
    doc.removeEventListener('visibilitychange', arm);
  };
}

/** L'adresse du rechargement : le jeu, jamais la page d'accueil (`?jouer` si rien ne le lance). */
export function gameUrl(href: string): string {
  const url = new URL(href);
  if (startsGameDirectly(url.search)) return href;
  const lang = url.searchParams.get('lang');
  url.search = lang === null ? 'jouer' : `jouer&lang=${encodeURIComponent(lang)}`;
  return url.toString();
}
