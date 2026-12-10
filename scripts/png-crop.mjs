// Gros plan d'une capture PNG (addendum 0.1.1 §0.6) : découpe un rectangle et l'agrandit sans
// lissage, pour voir un détail lointain (horizon, rayures, jointure) pixel par pixel.
//
//   node scripts/png-crop.mjs <entrée.png> <x,y,largeur,hauteur> --out <sortie.png> [--scale 4]
//
// Code de sortie : 0 si l'image est écrite, 2 en cas d'erreur.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// pngjs, livré avec Playwright : pas de dépendance de plus.
const { PNG } = require('playwright-core/lib/utilsBundle');

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const [input, rect] = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const out = option('--out');
const scale = Number(option('--scale') ?? 4);
const [x, y, w, h] = (rect ?? '').split(',').map(Number);
if (!input || !out || ![x, y, w, h, scale].every((n) => Number.isInteger(n) && n >= 0) || !scale) {
  console.error(
    'usage : node scripts/png-crop.mjs <entrée.png> <x,y,largeur,hauteur> --out <sortie.png> [--scale 4]',
  );
  process.exit(2);
}

const src = PNG.sync.read(readFileSync(input));
if (x + w > src.width || y + h > src.height) {
  console.error(`rectangle hors de l'image (${src.width} × ${src.height})`);
  process.exit(2);
}
const dst = new PNG({ width: w * scale, height: h * scale });
for (let j = 0; j < dst.height; j++) {
  for (let i = 0; i < dst.width; i++) {
    const from = ((y + Math.floor(j / scale)) * src.width + x + Math.floor(i / scale)) * 4;
    src.data.copy(dst.data, (j * dst.width + i) * 4, from, from + 4);
  }
}
writeFileSync(out, PNG.sync.write(dst));
console.log(`${out} : ${dst.width} × ${dst.height}`);
