// Draw calls et triangles de scènes figées, vue de poursuite (budget GDD §16 : moins de 250 ;
// addendum 0.2 : « inchangés à 2 près »). Pour comparer avec une version antérieure, lancer le
// même script dans un worktree de cette version (le serveur de dev sert le dossier courant).
//
//   node --experimental-strip-types scripts/draw-calls.ts ["seed=7&nodepot&hour=12" …]
//   (les paramètres de la scène remplacent ceux par défaut : "…&view=cinematic&advance=27")
import { twoFrames, withDevPage } from './lib/devPage.ts';

const DEFAULT_SCENES = [
  'seed=7&nodepot&hour=12',
  'seed=7&nodepot&hour=24',
  'seed=11&nodepot&hour=12',
  'seed=11&nodepot&hour=24',
];
const args = process.argv.slice(2);
const scenes = args.length > 0 ? args : DEFAULT_SCENES;

await withDevPage({ width: 960, height: 540 }, async (page, base) => {
  for (const scene of scenes) {
    // Les paramètres de la scène priment (le jeu lit la première valeur d'un paramètre).
    const url = new URLSearchParams('debug&quality=4&view=chase&freeze=1&advance=3');
    for (const [key, value] of new URLSearchParams(scene)) url.set(key, value);
    await page.goto(`${base}/?${url.toString().replace(/=(?=&|$)/g, '')}`);
    await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
    await twoFrames(page);
    const s = await page.evaluate(() => window.__tchou!.state());
    console.log(`${scene}\tdraw calls ${s.drawCalls}\ttriangles ${s.triangles}`);
  }
});
