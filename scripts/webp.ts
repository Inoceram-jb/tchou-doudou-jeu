// Image → WebP optimisé, par Chromium (aucune dépendance de plus) : images de la page d'accueil
// (addendum 0.5 B5, C1).
//
//   npm run webp -- <entrée.png> <sortie.webp> [--width 1600] [--quality 0.8]
//
// --width : largeur de sortie (proportions gardées ; jamais d'agrandissement) ; --quality : 0 à 1.
// La transparence est gardée.
import { readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import { chromium } from '@playwright/test';

const args = process.argv.slice(2);
const flag = (name: string): string | null => {
  const i = args.indexOf(name);
  return i >= 0 ? (args[i + 1] ?? null) : null;
};
const [input, output] = args.filter(
  (a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'),
);
if (!input || !output) {
  console.error(
    'usage : npm run webp -- <entrée.png> <sortie.webp> [--width 1600] [--quality 0.8]',
  );
  process.exit(1);
}
const width = Number(flag('--width') ?? 0);
const quality = Number(flag('--quality') ?? 0.8);
const mime =
  extname(input).toLowerCase() === '.jpg' ? 'image/jpeg' : `image/${extname(input).slice(1)}`;
const source = `data:${mime};base64,${readFileSync(input).toString('base64')}`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const result = await page.evaluate(
    async ({ src, w, q }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = w > 0 && w < img.naturalWidth ? w / img.naturalWidth : 1;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { url: canvas.toDataURL('image/webp', q), w: canvas.width, h: canvas.height };
    },
    { src: source, w: width, q: quality },
  );
  const bytes = Buffer.from(result.url.slice(result.url.indexOf(',') + 1), 'base64');
  writeFileSync(output, bytes);
  console.log(`${output} : ${result.w}×${result.h}, ${Math.round(bytes.length / 1024)} Ko`);
} finally {
  await browser.close();
}
