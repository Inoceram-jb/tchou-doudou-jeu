/** En deçà, la rangée est au bord (arrondis du navigateur, px CSS). */
const EDGE_PX = 0.5;

/**
 * Rangée des lettres au doigt (0.9 D1) : un fondu de chaque côté où des lettres sont cachées.
 * `scroll` : défilement ; `content` : largeur de toutes les lettres ; `view` : largeur visible.
 */
export function rowFades(
  scroll: number,
  content: number,
  view: number,
): { left: boolean; right: boolean } {
  return { left: scroll > EDGE_PX, right: scroll < content - view - EDGE_PX };
}

/**
 * Défilement qui montre la lettre `[left, left + width]` : inchangé si elle est déjà visible,
 * sinon elle vient au milieu, sans dépasser les bords de la rangée.
 */
export function scrollToShow(
  scroll: number,
  left: number,
  width: number,
  view: number,
  content: number,
): number {
  if (left >= scroll && left + width <= scroll + view) return scroll;
  const centered = left - (view - width) / 2;
  return Math.min(Math.max(0, centered), Math.max(0, content - view));
}
