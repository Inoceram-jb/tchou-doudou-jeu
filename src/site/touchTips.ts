/**
 * Conseils au parent, sur tablette et téléphone (addendum 0.8 D, §1 « Page d'accueil ») :
 * installer le jeu, garder l'enfant dedans (Accès guidé, épinglage), le son. Affichés au doigt
 * seulement (`site.css`), à la place de l'ancien avertissement « à jouer sur ordinateur ».
 */

import type { SiteText } from '../i18n/site';

type TipsText = SiteText['tips'];

/** Partager, comme dans Safari : un carré ouvert, une flèche vers le haut. */
const shareGlyph = (label: string): string =>
  `<svg class="site-glyph" viewBox="0 0 24 24" role="img" aria-label="${label}">
  <path d="M8 9H6v12h12V9h-2M12 2v12M8 6l4-4 4 4" fill="none" stroke="currentColor"
    stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const LOCK_ART = `<svg class="site-tip-art" viewBox="0 0 112 112" aria-hidden="true">
  <rect width="112" height="112" rx="26" fill="#fff"/>
  <path d="M38 52V40a18 18 0 0 1 36 0v12" fill="none" stroke="#2a2733" stroke-width="9"
    stroke-linecap="round"/>
  <rect x="26" y="50" width="60" height="44" rx="12" fill="#ffc53d"/>
  <circle cx="56" cy="68" r="7" fill="#2a2733"/><rect x="53" y="70" width="6" height="13" rx="3"
    fill="#2a2733"/></svg>`;

const SOUND_ART = `<svg class="site-tip-art" viewBox="0 0 112 112" aria-hidden="true">
  <rect width="112" height="112" rx="26" fill="#fff"/>
  <path d="M24 46h14l20-16v52L38 66H24z" fill="#3e8ede" stroke="#3e8ede" stroke-width="6"
    stroke-linejoin="round"/>
  <path d="M70 44a16 16 0 0 1 0 24M78 34a30 30 0 0 1 0 44" fill="none" stroke="#3e8ede"
    stroke-width="7" stroke-linecap="round"/></svg>`;

interface Tip {
  readonly art: string;
  readonly title: string;
  readonly text: string;
  /** Pas à pas par système ; absent : un conseil pour tous. */
  readonly ios?: string;
  readonly android?: string;
}

const tips = (icon: string, t: TipsText): readonly Tip[] => [
  {
    art: `<img class="site-tip-art site-tip-icon" src="${icon}" alt="" width="112" height="112" />`,
    ...t.install,
    ios: t.install.ios.replace('{share}', shareGlyph(t.share)),
  },
  { art: LOCK_ART, ...t.lock },
  { art: SOUND_ART, ...t.sound },
];

/** Typographie : guillemets collés à leur texte, nombre collé à son unité (pas de « » seul en ligne). */
export const keepTogether = (html: string): string =>
  html
    .split(/(<[^>]*>)/)
    .map((part) =>
      part.startsWith('<')
        ? part // une balise (le dessin « Partager ») : ses attributs ne changent pas
        : part.replace(/« /g, '«&nbsp;').replace(/ »/g, '&nbsp;»').replace(/(\d) /g, '$1&nbsp;'),
    )
    .join('');

const step = (system: string, colon: string, how: string | undefined): string =>
  how ? `<p class="site-os"><b>${system}</b>${colon} ${keepTogether(how)}</p>` : '';

/** La section des conseils ; `icon` : l'icône du jeu installé (comme sur l'écran d'accueil). */
export function touchTipsHtml(icon: string, t: TipsText): string {
  return `
  <section class="site-touch" data-testid="site-touch">
    <h2>${t.heading}</h2>
    <p class="site-touch-lead">${t.lead}</p>
    <ul>${tips(icon, t)
      .map(
        (tip) =>
          `<li>${tip.art}<div><h3>${tip.title}</h3><p>${keepTogether(tip.text)}</p>${step('iPhone, iPad', t.colon, tip.ios)}${step('Android', t.colon, tip.android)}</div></li>`,
      )
      .join('')}</ul>
  </section>`;
}
