/**
 * Le soleil et la lune de la page d'accueil (addendum 0.5 B3, C), en SVG : les visages du jeu
 * (`src/sky/skyFaces.ts`, dessinés sur un canvas pour Three.js) redessinés sans Three.js. Soleil
 * souriant aux 12 rayons pointus, anneau doré et reflets dans les yeux ; croissant de lune
 * souriant, tourné vers la droite.
 */
const INK = '#6b4a2e';
const CHEEK = '#ff8c8c8c';

const SUN_RAYS = Array.from({ length: 12 }, (_, i) => {
  const a = (i / 12) * Math.PI * 2;
  const side = Math.PI / 24;
  const pt = (r: number, ang: number) =>
    `${(50 + Math.cos(ang) * r).toFixed(1)},${(50 + Math.sin(ang) * r).toFixed(1)}`;
  return `<polygon points="${pt(27, a - side)} ${pt(46, a)} ${pt(27, a + side)}" fill="#ffb938"/>`;
}).join('');

export const SUN_SVG = `<svg class="site-sun" viewBox="0 0 100 100" aria-hidden="true">
  ${SUN_RAYS}
  <circle cx="50" cy="50" r="29" fill="#f5a623"/>
  <circle cx="50" cy="50" r="27" fill="#ffd84a"/>
  <circle cx="38" cy="56" r="4.5" fill="${CHEEK}"/><circle cx="62" cy="56" r="4.5" fill="${CHEEK}"/>
  <circle cx="42" cy="45" r="2.8" fill="${INK}"/><circle cx="58" cy="45" r="2.8" fill="${INK}"/>
  <circle cx="41.2" cy="44" r="1" fill="#fff"/><circle cx="57.2" cy="44" r="1" fill="#fff"/>
  <path d="M42 56.1a9 9 0 0 0 16 0" fill="none" stroke="${INK}" stroke-width="2.3" stroke-linecap="round"/>
</svg>`;

export const MOON_SVG = `<svg class="site-moon" viewBox="0 0 100 100" aria-hidden="true">
  <defs><mask id="site-crescent"><rect width="100" height="100" fill="#fff"/>
    <circle cx="68" cy="40" r="30" fill="#000"/></mask></defs>
  <circle cx="48" cy="52" r="36" fill="#fff2b8" mask="url(#site-crescent)"/>
  <circle cx="30" cy="46" r="3.6" fill="${INK}"/>
  <circle cx="26" cy="60" r="4.5" fill="${CHEEK}"/>
  <path d="M28 66q8 6 16 0" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>
</svg>`;
