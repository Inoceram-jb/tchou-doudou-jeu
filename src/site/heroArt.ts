/**
 * Calques et gabarit de l'image principale (addendum 0.5 C1, C2, C3) : le décor dans son cadre
 * blanc, le train qui déborde vers le spectateur, et 12 objets chamboulés autour.
 * Tous les WebP sont dans `public/site/` (cible totale < 600 Ko, testée dans `heroArt.test.ts`).
 */
export interface HeroPropSpec {
  readonly id: string;
  readonly file: string;
  readonly width: number;
  readonly height: number;
}

export const HERO_DECOR_DAY = 'decor-jour.webp';
export const HERO_DECOR_NIGHT = 'decor-nuit.webp';
export const HERO_TRAIN = 'train.webp';

export const HERO_PROPS: readonly HeroPropSpec[] = [
  { id: 'vache', file: 'vache.webp', width: 420, height: 384 },
  { id: 'mouton-1', file: 'mouton-1.webp', width: 360, height: 328 },
  { id: 'mouton-2', file: 'mouton-2.webp', width: 360, height: 332 },
  { id: 'ballon-rouge', file: 'ballon-rouge.webp', width: 260, height: 505 },
  { id: 'ballon-jaune', file: 'ballon-jaune.webp', width: 260, height: 438 },
  { id: 'ballon-bleu', file: 'ballon-bleu.webp', width: 260, height: 537 },
  { id: 'chiffre-1', file: 'chiffre-1.webp', width: 240, height: 348 },
  { id: 'chiffre-2', file: 'chiffre-2.webp', width: 240, height: 314 },
  { id: 'chiffre-3', file: 'chiffre-3.webp', width: 240, height: 312 },
  { id: 'lettre-A', file: 'lettre-A.webp', width: 240, height: 262 },
  { id: 'lettre-B', file: 'lettre-B.webp', width: 240, height: 285 },
  { id: 'lettre-C', file: 'lettre-C.webp', width: 240, height: 256 },
];

export const HERO_LAYERS: readonly string[] = [
  HERO_DECOR_DAY,
  HERO_DECOR_NIGHT,
  HERO_TRAIN,
  ...HERO_PROPS.map((p) => p.file),
];

export function heroHtml(asset: (path: string) => string, alt: string): string {
  const props = HERO_PROPS.map(
    (p) =>
      `<img class="site-hero-prop site-hero-${p.id}" src="${asset(`site/${p.file}`)}" ` +
      `width="${p.width}" height="${p.height}" alt="" aria-hidden="true" decoding="async" />`,
  ).join('\n    ');

  return `
  <div class="site-hero" data-testid="site-hero">
    <div class="site-hero-frame" data-testid="site-hero-frame">
      <img class="site-hero-day" src="${asset(`site/${HERO_DECOR_DAY}`)}" width="1600" height="900"
        alt="${alt}" />
      <img class="site-hero-night" src="${asset(`site/${HERO_DECOR_NIGHT}`)}" width="1600" height="900"
        alt="" aria-hidden="true" loading="lazy" />
    </div>
    <div class="site-hero-train" data-testid="site-hero-train" aria-hidden="true">
      <img src="${asset(`site/${HERO_TRAIN}`)}" width="1200" height="1089" alt="" />
      <span class="site-hero-headlight"></span>
      <span class="site-hero-cab-glow"></span>
    </div>
    ${props}
  </div>`;
}
