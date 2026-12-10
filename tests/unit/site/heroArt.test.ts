import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RECORDED_NAME } from '../../../src/save/constants';
import { HERO_LAYERS, HERO_PROPS, heroHtml } from '../../../src/site/heroArt';

const SITE_DIR = join(process.cwd(), 'public', 'site');
const MAX_HERO_BYTES = 600 * 1024;

describe('heroArt (addendum 0.5 C1, C2)', () => {
  it('tous les calques WebP existent dans public/site/ et pèsent moins de 600 Ko au total', () => {
    expect(HERO_LAYERS.length).toBe(15);
    let totalBytes = 0;
    for (const file of HERO_LAYERS) {
      const fullPath = join(SITE_DIR, file);
      expect(existsSync(fullPath), `${file} manquant`).toBe(true);
      totalBytes += statSync(fullPath).size;
    }
    expect(totalBytes).toBeLessThan(MAX_HERO_BYTES);
  });

  it('assemble le décor dans son cadre, le train et les 12 objets chamboulés sans prénom', () => {
    const html = heroHtml((p) => `/${p}`, 'Un train');
    expect(html).toContain('alt="Un train"');
    expect(html).toContain('data-testid="site-hero-frame"');
    expect(html).toContain('/site/decor-jour.webp');
    expect(html).toContain('/site/decor-nuit.webp');
    expect(html).toContain('data-testid="site-hero-train"');
    expect(html).toContain('/site/train.webp');
    expect(HERO_PROPS).toHaveLength(12);
    for (const prop of HERO_PROPS) {
      expect(html).toContain(`/site/${prop.file}`);
    }
    expect(html.toLowerCase()).not.toContain(RECORDED_NAME.toLowerCase());
  });
});
