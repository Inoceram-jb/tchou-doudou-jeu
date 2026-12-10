import type { SiteText } from '../i18n/site';

/**
 * Le bouton de dons, en bas de la page d'accueil (addendum 0.9.1) ; jamais dans le jeu.
 * Sans adresse Ko-fi, le bloc n'est pas affiché.
 */
export const SUPPORT_URL: string = 'https://ko-fi.com/honkingbadger';

/** Le bloc « Soutenir » ; rien si l'adresse est vide ou n'est pas en https. */
export function supportHtml(t: SiteText['support'], url: string = SUPPORT_URL): string {
  if (!url.startsWith('https://')) return '';
  return `
    <section class="site-support" data-testid="site-support">
      <p>${t.ask}
        <span class="site-note">${t.note}</span></p>
      <a class="site-support-link" href="${url}" target="_blank" rel="noopener noreferrer">
        <span aria-hidden="true">☕</span> ${t.button}</a>
    </section>`;
}
