// Planche de captures PNG (relecture M1, addendum 0.2 §0) : met des images côte à côte, par
// exemple avant | après, ligne par ligne, pour les regarder en une seule fois. Chaque image est
// réduite d'un facteur entier (moyenne des pixels) ; une marge claire sépare les cases.
//
//   node scripts/png-sheet.mjs --cols 2 [--shrink 2] --out <planche.png> <a.png> <b.png> …
//
// Les images sont rangées dans l'ordre donné, de gauche à droite puis de haut en bas ; elles
// doivent avoir la même taille. Code de sortie : 0 si la planche est écrite, 2 en cas d'erreur.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// pngjs, livré avec Playwright : pas de dépendance de plus.
const { PNG } = require('playwright-core/lib/utilsBundle');

const GAP = 8;
const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const inputs = args.filter((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
const out = option('--out');
const cols = Number(option('--cols') ?? 2);
const shrink = Number(option('--shrink') ?? 2);
if (!out || inputs.length === 0 || ![cols, shrink].every((n) => Number.isInteger(n) && n > 0)) {
  console.error(
    'usage : node scripts/png-sheet.mjs --cols 2 [--shrink 2] --out <planche.png> <a.png> …',
  );
  process.exit(2);
}

const images = inputs.map((f) => PNG.sync.read(readFileSync(f)));
const { width, height } = images[0];
if (images.some((im) => im.width !== width || im.height !== height)) {
  console.error(`images de tailles différentes (la première : ${width} × ${height})`);
  process.exit(2);
}
const w = Math.floor(width / shrink);
const h = Math.floor(height / shrink);
const rows = Math.ceil(images.length / cols);
const sheet = new PNG({ width: cols * w + (cols + 1) * GAP, height: rows * h + (rows + 1) * GAP });
sheet.data.fill(255);

images.forEach((im, k) => {
  const ox = GAP + (k % cols) * (w + GAP);
  const oy = GAP + Math.floor(k / cols) * (h + GAP);
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const sum = [0, 0, 0];
      for (let dj = 0; dj < shrink; dj++) {
        for (let di = 0; di < shrink; di++) {
          const p = ((j * shrink + dj) * width + i * shrink + di) * 4;
          for (let c = 0; c < 3; c++) sum[c] += im.data[p + c];
        }
      }
      const q = ((oy + j) * sheet.width + ox + i) * 4;
      for (let c = 0; c < 3; c++) sheet.data[q + c] = Math.round(sum[c] / (shrink * shrink));
      sheet.data[q + 3] = 255;
    }
  }
});
writeFileSync(out, PNG.sync.write(sheet));
console.log(`${out} : ${sheet.width} × ${sheet.height}, ${images.length} images`);
