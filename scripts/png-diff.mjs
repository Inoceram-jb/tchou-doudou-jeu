// Compare deux captures PNG de même taille (avant/après d'un correctif, addendum 0.1.1 §0.6).
//
//   node scripts/png-diff.mjs <avant.png> <après.png> [--threshold 8] [--out diff.png]
//
// Affiche le nombre de pixels différents (écart d'au moins `threshold` sur un canal, 0 à 255)
// et le rectangle qui les contient, pour savoir où l'image a changé (scène ou HUD).
// `--out` écrit l'image « après » pâlie, les pixels différents en rouge vif.
// Code de sortie : 0 si identiques, 1 si différentes, 2 en cas d'erreur.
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
const files = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const threshold = Number(option('--threshold') ?? 8);
const out = option('--out');
if (files.length !== 2 || !Number.isFinite(threshold)) {
  console.error(
    'usage : node scripts/png-diff.mjs <avant.png> <après.png> [--threshold 8] [--out diff.png]',
  );
  process.exit(2);
}

const [a, b] = files.map((f) => PNG.sync.read(readFileSync(f)));
if (a.width !== b.width || a.height !== b.height) {
  console.error(`tailles différentes : ${a.width}x${a.height} et ${b.width}x${b.height}`);
  process.exit(2);
}

const mask = new PNG({ width: a.width, height: a.height });
let count = 0;
let x0 = a.width;
let y0 = a.height;
let x1 = -1;
let y1 = -1;
for (let y = 0; y < a.height; y++) {
  for (let x = 0; x < a.width; x++) {
    const i = (y * a.width + x) * 4;
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(a.data[i + c] - b.data[i + c]));
    const same = d < threshold;
    for (let c = 0; c < 3; c++) {
      mask.data[i + c] = same ? 200 + (b.data[i + c] >> 3) : c === 0 ? 255 : 0;
    }
    mask.data[i + 3] = 255;
    if (same) continue;
    count++;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
}

if (out) writeFileSync(out, PNG.sync.write(mask));
const total = a.width * a.height;
if (count === 0) {
  console.log(`identiques (${a.width}x${a.height}, seuil ${threshold})`);
  process.exit(0);
}
const pct = ((100 * count) / total).toFixed(2);
console.log(`${count} pixels différents (${pct} %), dans x ${x0}..${x1}, y ${y0}..${y1}`);
process.exit(1);
