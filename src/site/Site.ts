import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './site.css';
import { isLocale, resolveLocale, type Locale } from '../i18n/locale';
import { savedLocale, saveLocale } from '../i18n/savedLocale';
import { SITE_TEXT, type SiteText } from '../i18n/site';
import { cleanPlayerName, savedPlayerName } from './playerName';
import { siteHtml } from './sitePage';
import { isNightAt } from './skyMode';

type GameModule = { startGame(playerName: string | null): void };

/** « version 1.0 » ou « version 1.0.2 » : celle de `package.json`, sans `.0` final (mot commun aux langues). */
export function versionLabel(version: string): string {
  return `version ${version.replace(/\.0$/, '')}`;
}

/** `localStorage`, ou `null` si le navigateur en refuse l'accès. */
function browserStorage(): Storage | null {
  try {
    return localStorage;
  } catch {
    return null;
  }
}

/**
 * Jour ou nuit (addendum 0.5 B3) : selon l'heure locale au départ, puis au gré du bouton (le
 * soleil se couche, la lune se lève : en CSS). Le choix n'est pas enregistré.
 */
function setupSky(site: HTMLElement, t: SiteText): void {
  const toggle = site.querySelector<HTMLButtonElement>('.site-sky')!;
  const show = (night: boolean): void => {
    site.dataset.sky = night ? 'night' : 'day';
    toggle.setAttribute('aria-label', night ? t.toDay : t.toNight);
  };
  // Changer de langue ne change pas le ciel.
  show(site.dataset.sky ? site.dataset.sky === 'night' : isNightAt(new Date()));
  toggle.addEventListener('click', () => show(site.dataset.sky !== 'night'));
}

/** `?lang` l'emporterait sur le choix fait au sélecteur : on l'ôte de l'adresse. */
function dropLangParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('lang')) return;
  url.searchParams.delete('lang');
  window.history.replaceState(window.history.state, '', url);
}

/**
 * Page d'accueil (addendum 0.5 A1, B) : image, prénom facultatif, « Jouer », le jeu, les
 * commandes, les crédits ; en français ou en anglais (addendum 1.0).
 * « Jouer » demande le plein écran (dans le geste), masque la page et lance le jeu ; ce clic
 * est l'activation qui permet au son de démarrer. Le jeu est préchargé au repos.
 */
export function showSite(root: HTMLElement, loadGame: () => Promise<GameModule>): void {
  const storage = browserStorage();
  const site = document.createElement('main');
  site.className = 'site';
  site.dataset.testid = 'site';

  let launched = false;
  const launch = (rawName: string): void => {
    if (launched) return;
    launched = true;
    // Android : en plein écran, le paysage se verrouille (addendum 0.8 §3) ; ailleurs, refusé.
    void document.documentElement
      .requestFullscreen?.()
      .then(() =>
        (screen.orientation as { lock?: (o: string) => Promise<void> }).lock?.('landscape'),
      )
      .catch(() => undefined);
    const name = cleanPlayerName(rawName);
    site.remove();
    void loadGame().then(({ startGame }) => startGame(name));
  };

  const nameInput = (): HTMLInputElement =>
    site.querySelector<HTMLInputElement>('input[name="name"]')!;

  const choose = (locale: Locale): void => {
    if (storage) saveLocale(storage, locale);
    dropLangParam();
    render(locale, nameInput().value);
    site.querySelector<HTMLButtonElement>(`[data-locale="${locale}"]`)!.focus();
  };

  const render = (locale: Locale, name: string): void => {
    const t = SITE_TEXT[locale];
    document.documentElement.lang = locale;
    site.innerHTML = siteHtml(locale);
    site.querySelector('.site-version')!.textContent = versionLabel(__APP_VERSION__);
    setupSky(site, t);
    const input = nameInput();
    input.value = name;
    site.querySelector('form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      launch(input.value);
    });
    for (const button of site.querySelectorAll<HTMLButtonElement>('[data-locale]')) {
      button.addEventListener('click', () => {
        const picked = button.dataset.locale;
        if (isLocale(picked)) choose(picked);
      });
    }
  };

  const locale = resolveLocale({
    search: window.location.search,
    saved: storage && savedLocale(storage),
    languages: navigator.languages,
  });
  render(locale, storage ? savedPlayerName(storage) : '');
  root.prepend(site);

  const preload = (): void => void loadGame();
  if ('requestIdleCallback' in window) requestIdleCallback(preload);
  else setTimeout(preload, 1000);
}
