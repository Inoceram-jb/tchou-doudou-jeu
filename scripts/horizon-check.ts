// Scintillement de l'horizon (addendum 0.1.1, B6) : 60 gros plans de l'horizon du biome montagne,
// caméra en mouvement (le train roule), et pour chacun la part de pixels « en rayure ».
//
//   npm run horizon:check [-- --biome mountain] [--frames 60] [--max 0.0003]
//
// Une rayure de z-fighting fait un pixel de large : un pixel plus clair (ou plus sombre) que ses
// deux voisins de gauche et de droite, ou du dessus et du dessous. Un aplat, un dégradé de
// brouillard ou le bord d'une silhouette n'en font presque pas. Le pire gros plan est gardé dans
// captures/<date>/horizon-pire.png (agrandi 3 fois).
// Code de sortie : 0 si la médiane des captures est sous le seuil, 1 sinon.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { withDevPage } from './lib/devPage.ts';

const require = createRequire(import.meta.url);
// pngjs, livré avec Playwright : pas de dépendance de plus.
const { PNG } = require('playwright-core/lib/utilsBundle');

const WIDTH = 1920;
const HEIGHT = 1080;
/** Bande de ciel et de pics, entre les lettres du prénom et le compteur de wagons (HUD exclu). */
const CLIP = { x: 580, y: 50, width: 1040, height: 130 };
/** Écart de luminance (0 à 255) à partir duquel un pixel se détache de ses voisins. */
const CONTRAST = 2;
/** Au-delà, ce n'est plus une rayure entre deux silhouettes voisines mais un bord de décor. */
const MAX_CONTRAST = 16;
const PALE_LUMA = 150;
const PALE_CHROMA = 70;
const SECONDS_BETWEEN = 0.5;

const args = process.argv.slice(2);
const option = (name: string, fallback: string): string => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? fallback) : fallback;
};
const biome = option('--biome', 'mountain');
const frames = Number(option('--frames', '60'));
// Mesuré le 9/11/2026 : médiane de 0,118 % avec les deux couches coplanaires, 0,003 % séparées.
const max = Number(option('--max', '0.0003'));

/** Part des pixels plus clairs ou plus sombres que leurs deux voisins (en ligne ou en colonne). */
function stripeRatio(png: { width: number; height: number; data: Buffer }): number {
  const { width, height, data } = png;
  // Luminance d'un pixel de silhouette dans le brouillard (pâle, peu saturé) ; sinon NaN : le
  // décor devant l'horizon (sapins, chalets, immeubles) ne compte pas.
  const luma = (x: number, y: number): number => {
    const i = (y * width + x) * 4;
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    return l >= PALE_LUMA && Math.max(r, g, b) - Math.min(r, g, b) <= PALE_CHROMA ? l : NaN;
  };
  const between = (d: number): boolean => d >= CONTRAST && d <= MAX_CONTRAST;
  // Toute comparaison avec NaN est fausse : un voisin de décor écarte le pixel.
  const sticksOut = (a: number, b: number, c: number): boolean =>
    (between(b - a) && between(b - c)) || (between(a - b) && between(c - b));
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = luma(x, y);
      if (
        sticksOut(luma(x - 1, y), p, luma(x + 1, y)) ||
        sticksOut(luma(x, y - 1), p, luma(x, y + 1))
      )
        count++;
    }
  }
  return count / ((width - 2) * (height - 2));
}

function enlarge(png: { width: number; height: number; data: Buffer }, scale: number): Buffer {
  const out = new PNG({ width: png.width * scale, height: png.height * scale });
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const from = (Math.floor(y / scale) * png.width + Math.floor(x / scale)) * 4;
      png.data.copy(out.data, (y * out.width + x) * 4, from, from + 4);
    }
  }
  return PNG.sync.write(out);
}

const dir = join('captures', new Date().toISOString().slice(0, 10));
mkdirSync(dir, { recursive: true });

const result = await withDevPage({ width: WIDTH, height: HEIGHT }, async (page, base) => {
  await page.goto(`${base}/?seed=7&nodepot&autodrive&biome=${biome}&hour=10&quality=0&timescale=2`);
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  const sim = (): Promise<number> => page.evaluate(() => window.__tchou!.state().simSeconds ?? 0);
  const ratios: number[] = [];
  let worstRatio = -1;
  let worstShot: Buffer | null = null;
  let next = (await sim()) + 2;
  for (let i = 0; i < frames; i++) {
    await page.waitForFunction((t) => (window.__tchou!.state().simSeconds ?? 0) >= t, next, {
      timeout: 120_000,
    });
    next += SECONDS_BETWEEN;
    const shot = await page.screenshot({ clip: CLIP, animations: 'disabled', scale: 'css' });
    const ratio = stripeRatio(PNG.sync.read(shot));
    console.log(`capture ${String(i + 1).padStart(2)} : ${(ratio * 100).toFixed(3)} % en rayure`);
    ratios.push(ratio);
    if (ratio > worstRatio) {
      worstRatio = ratio;
      worstShot = shot;
    }
  }
  if (worstShot) {
    const file = join(dir, `horizon-pire-${biome}.png`);
    writeFileSync(file, enlarge(PNG.sync.read(worstShot), 3));
    console.log(file);
  }
  ratios.sort((a, b) => a - b);
  return { worst: worstRatio, median: ratios[ratios.length >> 1] ?? 0 };
});

// Le décor proche (neige, moutons, façades pâles) entre parfois dans la bande : on juge la
// médiane des captures, pas la pire.
const ok = result.median <= max;
const pct = (v: number): string => `${(v * 100).toFixed(3)} %`;
console.log(
  `médiane : ${pct(result.median)} (seuil ${pct(max)}), pire capture : ${pct(result.worst)} : ${ok ? 'pas de rayure' : 'RAYURES'}`,
);
process.exit(ok ? 0 : 1);
