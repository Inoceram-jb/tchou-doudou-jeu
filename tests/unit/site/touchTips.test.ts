import { describe, expect, it } from 'vitest';
import { SITE_EN } from '../../../src/i18n/site/en';
import { SITE_FR } from '../../../src/i18n/site/fr';
import { keepTogether, touchTipsHtml } from '../../../src/site/touchTips';

describe('conseils au parent (addendum 0.8 D)', () => {
  it('guillemets collés à leur texte, nombre collé à son unité', () => {
    expect(keepTogether('puis « Démarrer ». Après 7 jours')).toBe(
      'puis «&nbsp;Démarrer&nbsp;». Après 7&nbsp;jours',
    );
  });

  it('les balises (le dessin « Partager ») restent intactes', () => {
    const svg = '<svg viewBox="0 0 24 24"><path d="M8 9H6v12"/></svg>';
    expect(keepTogether(`Touchez ${svg} « Partager »`)).toBe(
      `Touchez ${svg} «&nbsp;Partager&nbsp;»`,
    );
    expect(touchTipsHtml('icone.png', SITE_FR.tips)).toContain('viewBox="0 0 24 24"');
  });

  it('aucun guillemet ne peut finir seul en début de ligne', () => {
    const html = touchTipsHtml('icone.png', SITE_FR.tips);
    expect(html).not.toMatch(/« | »/);
    expect(html).toContain('Accès guidé');
    expect(html).toContain('Épinglage d’application');
  });

  it('en anglais (addendum 1.0) : le dessin « Share » et les réglages dans leur langue', () => {
    const html = touchTipsHtml('icone.png', SITE_EN.tips);
    expect(html).toContain('aria-label="Share"');
    expect(html).not.toContain('{share}');
    expect(html).toContain('<b>Android</b>: ');
    expect(html).toContain('Guided Access');
  });
});
