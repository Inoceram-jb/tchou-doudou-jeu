import { LOCALE_NAMES, LOCALES, type Locale } from '../i18n/locale';
import { SITE_TEXT, type SiteText } from '../i18n/site';
import { MAX_NAME_LENGTH } from '../save/constants';
import { childControls, keyName, padLabel, parentControls } from './controls';
import { heroHtml } from './heroArt';
import { MOON_SVG, SUN_SVG } from './skyArt';
import { SOURCE_URL, supportHtml } from './support';
import { touchTipsHtml } from './touchTips';

/**
 * Le contenu de la page d'accueil (addendum 0.5 B1, B2) ; les textes sont dans `i18n/site/`.
 * Aucun prénom (addendum 0.5 §1). Les comportements sont dans `Site.ts`.
 */
type ControlsText = SiteText['controls'];

const asset = (path: string): string => `${import.meta.env.BASE_URL}${path}`;

const FACE = new Set(['A', 'B', 'X', 'Y']);

/** Un contrôle de la manette : pastille de couleur (A, B, X, Y), flèche de la croix, ou nom. */
function padHtml(control: string): string {
  if (FACE.has(control)) return `<span class="site-btn site-btn-${control}">${control}</span>`;
  if (control.startsWith('DPAD_')) return `<kbd>${padLabel(control)}</kbd>`;
  return `<span class="site-btn site-btn-named">${padLabel(control)}</span>`;
}

const keyHtml = (code: string, t: ControlsText): string => `<kbd>${keyName(code, t)}</kbd>`;

/**
 * Une case : les contrôles, puis les flèches regroupées derrière `arrows` (« croix ← → ») ;
 * sur un téléphone en portrait, le libellé passe à la ligne, les flèches restent ensemble.
 */
function cell(
  controls: readonly string[],
  isArrow: (control: string) => boolean,
  arrows: string,
  html: (control: string) => string,
): string {
  const arrowHtml = controls.filter(isArrow).map(html);
  const others = controls.filter((c) => !isArrow(c)).map(html);
  if (arrowHtml.length > 0) {
    others.push(`${arrows} <span class="site-nowrap">${arrowHtml.join(' ')}</span>`);
  }
  return others.join(' ');
}

const padCell = (pad: readonly string[], t: ControlsText): string =>
  cell(pad, (c) => c.startsWith('DPAD_'), t.dpad, padHtml);

const CAMERA_GLYPH = `<svg class="site-glyph" viewBox="0 0 24 24" aria-hidden="true">
  <path d="M3 8h4l2-3h6l2 3h4v12H3z" fill="#fff"/><circle cx="12" cy="13.5" r="3.5" fill="#ffc53d"/></svg>`;

/** Commandes de l'écran (addendum 0.8 B), comme l'enfant les voit : levier, pastilles, flèches. */
const touchHtml = (t: ControlsText): Readonly<Record<string, string>> => ({
  T_ACCELERATE: `${t.leverUp} <span class="site-emoji">🐢 🐇 🐆</span>`,
  T_BRAKE: `${t.leverDown} <span class="site-note">${t.leverReverse}</span>`,
  T_WHISTLE: '<span class="site-btn site-btn-X">♫</span>',
  T_CAMERA: `<span class="site-btn site-btn-Y">${CAMERA_GLYPH}</span>`,
  T_LEFT: '<kbd>←</kbd>',
  T_RIGHT: '<kbd>→</kbd>',
  T_LIGHTS: '<span class="site-btn site-btn-white">💡</span>',
  T_DEPOT: `<span class="site-btn site-btn-white">🏠</span> <span class="site-note-inline">${t.whenStopped}</span>`,
});

const touchCell = (touch: readonly string[], t: ControlsText): string => {
  const html = touchHtml(t);
  return cell(
    touch,
    (c) => c === 'T_LEFT' || c === 'T_RIGHT',
    t.screenArrows,
    (c) => html[c] ?? c,
  );
};

/**
 * Colonnes : au doigt (tablette, téléphone) ou au clavier (ordinateur), selon l'écran
 * (`site.css`, addendum 0.8 D) ; la manette, partout.
 */
function controlsHtml(t: ControlsText): string {
  const child = childControls(t)
    .map(
      (r) =>
        `<tr><td>${r.label}</td><td class="site-col-touch">${touchCell(r.touch, t)}</td><td>${padCell(r.pad, t)}</td><td class="site-col-keys site-nowrap">${r.keys.map((k) => keyHtml(k, t)).join(' ')}</td></tr>`,
    )
    .join('');
  const { menu, copilot } = parentControls(t);
  const plus = ' + ';
  return `
    <table>
      <thead><tr><th>${t.forChild}</th><th class="site-col-touch">${t.touch}</th><th>${t.pad}</th><th class="site-col-keys">${t.keyboard}</th></tr></thead>
      <tbody>${child}
        <tr class="site-group"><td colspan="4">${t.forGrownUp}</td></tr>
        <tr>
          <td>${t.parentMenu}
            <span class="site-note">${t.parentGate}</span></td>
          <td class="site-col-touch">${t.corner} <span class="site-note-inline">${menu.touchHoldSeconds}&nbsp;${t.seconds}</span></td>
          <td>${menu.pad.map(padHtml).join(plus)} <span class="site-note-inline">${menu.holdSeconds}&nbsp;${t.seconds}</span></td>
          <td class="site-col-keys">${menu.keys.map((k) => `<kbd>${k}</kbd>`).join(plus)}</td>
        </tr>
        <tr>
          <td>${t.copilot} <span class="site-note">${t.copilotNote}</span></td>
          <td class="site-col-touch">${t.computerOnly}</td>
          <td>${t.secondPad} ${padHtml(copilot.photo)} ${t.takesPhoto}</td>
          <td class="site-col-keys">${t.numpad} <kbd>${copilot.keys[0]}</kbd> ${t.to} <kbd>${copilot.keys[1]}</kbd>,
            ${t.mouse}</td>
        </tr>
      </tbody>
    </table>`;
}

const PAD_ICON = `<span class="site-pad" aria-hidden="true">${['Y', 'X', 'B', 'A']
  .map((b) => `<span class="site-btn-${b}">${b}</span>`)
  .join('')}</span>`;

const sticker = (id: string): string =>
  `<img class="site-sticker" src="${asset(`stickers/${id}.webp`)}" alt="" width="112" height="112" loading="lazy" />`;

const points = (t: SiteText['game']): readonly { art: string; title: string; text: string }[] => [
  { art: sticker('countryside'), ...t.age },
  { art: PAD_ICON, ...t.pad },
  { art: sticker('balloon'), ...t.grownUp },
  { art: sticker('night'), ...t.time },
];

/** « FR | EN » : le nom complet de chaque langue pour les lecteurs d'écran. */
const localesHtml = (current: Locale): string =>
  `<div class="site-lang" role="group" aria-label="Langue, language" data-testid="site-lang">${LOCALES.map(
    (l) =>
      `<button type="button" lang="${l}" data-locale="${l}" aria-label="${LOCALE_NAMES[l]}" aria-pressed="${l === current}">${l.toUpperCase()}</button>`,
  ).join('')}</div>`;

const HILLS = `<svg class="site-hills" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">
  <path class="site-hill-far" d="M0 120C180 40 360 60 520 110S860 50 1040 90 1320 60 1440 100V220H0Z"/>
  <path class="site-hill-near" d="M0 170C220 110 420 120 640 160S1060 110 1240 140 1400 150 1440 145V220H0Z"/>
</svg>`;

export function siteHtml(locale: Locale): string {
  const t = SITE_TEXT[locale];
  return `
  <div class="site-top">
    <p class="site-version" data-testid="site-version"></p>
    ${localesHtml(locale)}
    <button class="site-sky" type="button" data-testid="site-sky">${SUN_SVG}${MOON_SVG}</button>
  </div>
  <header class="site-header">
    <h1 class="site-title">Tchou-Doudou</h1>
    <p class="site-tagline">${t.tagline}</p>
  </header>
  ${heroHtml(asset, t.heroAlt)}
  <form class="site-launch">
    <label class="site-name">
      <span>${t.nameLabel}</span>
      <input name="name" type="text" maxlength="${MAX_NAME_LENGTH}" autocomplete="off"
        spellcheck="false" data-testid="site-name" />
    </label>
    <button class="site-play" type="submit" data-testid="site-play"><span class="site-play-a" aria-hidden="true">A</span>${t.play}</button>
  </form>
  <p class="site-name-tip" data-testid="site-name-tip">${t.nameTip}</p>
  <p class="site-advice">${t.advice}</p>
  ${touchTipsHtml(asset('icons/apple-touch-icon.png'), t.tips)}

  <section class="site-idea">
    <h2>${t.game.heading}</h2>
    <ul data-testid="site-idea">${points(t.game)
      .map((p) => `<li>${p.art}<div><h3>${p.title}</h3><p>${p.text}</p></div></li>`)
      .join('')}</ul>
  </section>

  ${HILLS}
  <div class="site-ground">
    <section class="site-controls">
      <h2>${t.controls.heading}</h2>
      <div class="site-board" data-testid="site-controls">${controlsHtml(t.controls)}</div>
    </section>
    <details class="site-credits" data-testid="site-credits">
      <summary>${t.credits.heading}</summary>
      <ul>
        <li>${t.credits.models}</li>
        <li>${t.credits.audio}</li>
        <li>${t.credits.tools}</li>
        <li>${t.credits.privacy}</li>
      </ul>
    </details>
    ${supportHtml(t.support)}
    <footer class="site-footer">${t.footer}
      <a class="site-source" href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer">${t.source}</a>
    </footer>
  </div>`;
}
