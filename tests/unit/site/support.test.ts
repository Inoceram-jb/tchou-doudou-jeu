import { describe, expect, it } from 'vitest';
import { SITE_FR } from '../../../src/i18n/site/fr';
import { supportHtml } from '../../../src/site/support';

const t = SITE_FR.support;

describe('bouton de dons (addendum 0.9.1)', () => {
  it('sans adresse, rien n’est affiché', () => {
    expect(supportHtml(t, '')).toBe('');
  });

  it('avec une adresse Ko-fi : lien externe sûr, dans un nouvel onglet', () => {
    const html = supportHtml(t, 'https://ko-fi.com/exemple');
    expect(html).toContain('href="https://ko-fi.com/exemple"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Soutenir');
    expect(html).toContain('data-testid="site-support"');
  });

  it('une adresse qui n’est pas en https est refusée', () => {
    expect(supportHtml(t, 'javascript:alert(1)')).toBe('');
    expect(supportHtml(t, 'http://ko-fi.com/exemple')).toBe('');
  });
});
