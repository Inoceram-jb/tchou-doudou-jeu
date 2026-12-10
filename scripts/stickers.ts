// Autocollants (addendum 0.3 §6) : photographie les vrais modèles du jeu dans le studio de pose
// (`?scene=stickers`), écrit `public/stickers/<id>.webp` (commités), puis la planche des 32,
// par page, sur fond clair et sur fond de jeu : `captures/<date>/planche-autocollants.png`.
//
//   npm run stickers                       (les 32)
//   npm run stickers -- --only cow,rain    (seulement ceux-là ; la planche les montre tous)
//   npm run stickers -- --only camel --toward 1,0.15,0   (vue de face, dans captures/<date>/)
//
// Un dessin peut remplacer une image à la main (même nom) : ne relancer alors que les autres.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { STICKER_PAGES, stickersOf } from '../src/stickers/catalog.ts';
import { withDevPage } from './lib/devPage.ts';

/** Côté d'un autocollant (px). */
const SIZE = 320;
const OUT = join('public', 'stickers');

const args = process.argv.slice(2);
const onlyAt = args.indexOf('--only');
const only = onlyAt >= 0 ? new Set((args[onlyAt + 1] ?? '').split(',')) : null;
// `--toward x,y,z` : un autre angle (vue de face d'un animal), écrit dans captures/<date>/
// sous `<id>-vue.webp` ; ni public/stickers/ ni la planche ne changent.
const towardAt = args.indexOf('--toward');
const toward =
  towardAt >= 0
    ? ((args[towardAt + 1] ?? '').split(',').map(Number) as [number, number, number])
    : null;
const day = join('captures', new Date().toLocaleDateString('sv-SE'));

const dataUrlBytes = (url: string): Buffer =>
  Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');

await withDevPage({ width: 800, height: 800 }, async (page, base) => {
  await page.goto(`${base}/?scene=stickers`);
  await page.waitForFunction(() => window.__stickerStudio !== undefined, null, {
    timeout: 120_000,
  });
  const ids = await page.evaluate(() => [...window.__stickerStudio!.ids]);
  const out = toward ? day : OUT;
  mkdirSync(out, { recursive: true });
  let bytes = 0;
  for (const id of ids) {
    if (only && !only.has(id)) continue;
    const url = await page.evaluate(
      ({ i, s, t }) => window.__stickerStudio!.render(i, s, t ?? undefined),
      { i: id, s: toward ? SIZE * 2 : SIZE, t: toward },
    );
    const data = dataUrlBytes(url);
    bytes += data.length;
    writeFileSync(join(out, toward ? `${id}-vue.webp` : `${id}.webp`), data);
  }
  console.log(`${only ? only.size : ids.length} autocollants, ${Math.round(bytes / 1024)} Ko`);
  if (toward) return;

  // Planche : les images publiées (fichiers), une ligne par page du catalogue, par fond.
  await page.goto(`${base}/`);
  const rows = STICKER_PAGES.map((p) => [...stickersOf(p)]);
  const sheet = await page.evaluate(async (pages) => {
    const list = pages.flat();
    const tile = 150;
    const backgrounds = ['#F6EAD4', '#8FD16A'];
    const width = tile * Math.max(...pages.map((row) => row.length));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = tile * pages.length * backgrounds.length;
    const ctx = canvas.getContext('2d')!;
    const load = (id: string) =>
      new Promise<HTMLImageElement>((ok, ko) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => ko(new Error(`planche : ${id}.webp introuvable`));
        img.src = `/stickers/${id}.webp?${Date.now()}`;
      });
    const images = new Map<string, HTMLImageElement>();
    for (const id of list) images.set(id, await load(id));
    const n = pages.length;
    backgrounds.forEach((bg, b) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, b * n * tile, width, n * tile);
      pages.forEach((row, r) => {
        row.forEach((id, i) => {
          ctx.drawImage(images.get(id)!, i * tile, (b * n + r) * tile, tile, tile);
        });
      });
    });
    return canvas.toDataURL('image/png');
  }, rows);
  mkdirSync(day, { recursive: true });
  const file = join(day, 'planche-autocollants.png');
  writeFileSync(file, dataUrlBytes(sheet));
  console.log(file);
});
