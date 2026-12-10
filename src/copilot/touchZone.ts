import type { Click } from '../input/MouseSource';

/**
 * Le curseur baguette fait 32 px, son point chaud est au centre (`copilotHud.css`). Un clic agit
 * sur toute sa surface (retour de recette M6 : viser un petit animal avec un seul pixel, c'est
 * trop dur ; plusieurs effets à la fois, ce n'est pas gênant).
 */
export const CURSOR_HALF_PIXELS = 15;
/**
 * Rayons par côté de la zone : un tous les 15 px. Un rayon coûte ≈ 1 ms (tout le décor) : 3 × 3
 * suffit pour ce qui est grand à l'écran ; les animaux, eux, sont testés un par un
 * (`underCursor`), si petits soient-ils.
 */
const GRID = 3;

/** Décalages de la grille (−1 à 1), du centre vers les bords : le point visé d'abord. */
const OFFSETS: readonly (readonly [number, number])[] = (() => {
  const list: [number, number][] = [];
  const half = (GRID - 1) / 2;
  for (let i = -half; i <= half; i++) {
    for (let j = -half; j <= half; j++) list.push([i / half, j / half]);
  }
  return list.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]));
})();

/** Remplit `out` avec les points de la zone du clic (x, y à plat, coordonnées normalisées). */
export function touchPoints(click: Click, out: number[]): number[] {
  out.length = 0;
  const hx = CURSOR_HALF_PIXELS * click.pixelX;
  const hy = CURSOR_HALF_PIXELS * click.pixelY;
  for (const [i, j] of OFFSETS) out.push(click.x + i * hx, click.y + j * hy);
  return out;
}

/**
 * Un objet centré en (x, y), de demi-taille (rx, ry) à l'écran, est-il sous le curseur ? Tout en
 * coordonnées normalisées.
 */
export function underCursor(click: Click, x: number, y: number, rx: number, ry: number): boolean {
  return (
    Math.abs(x - click.x) <= CURSOR_HALF_PIXELS * click.pixelX + rx &&
    Math.abs(y - click.y) <= CURSOR_HALF_PIXELS * click.pixelY + ry
  );
}
