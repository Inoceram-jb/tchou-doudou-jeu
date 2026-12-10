// Instant (temps simulé) où un compteur de `window.__tchou.state()` atteint une valeur, pour
// régler `advance=` d'une capture figée (le saut du wagon qui répond, jalon 0.3 E). Le jeu tourne
// à vitesse normale et l'état est relu à chaque image : la précision est de quelques pas logiques.
//
//   node --experimental-strip-types scripts/find-stat.ts "<requête>" <compteur> [valeur=1]
//   ex. : scripts/find-stat.ts "seed=11&biome=city&nodepot&autodrive&wagons=cars" wagonCars
//   <compteur> = sticker:<id> : instant où l'autocollant est gagné (lieu remarquable en vue).
import { withDevPage } from './lib/devPage.ts';

const [query, stat, raw] = process.argv.slice(2);
if (!query || !stat) {
  console.error('usage : find-stat.ts "<requête>" <compteur> [valeur=1]');
  process.exit(1);
}
const target = Number(raw ?? 1);

await withDevPage({ width: 640, height: 360 }, async (page, base) => {
  await page.goto(`${base}/?debug&quality=4&session=3600&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  const at = await page.waitForFunction(
    ([name, value]) => {
      const t = window.__tchou!;
      const s = t.state();
      const sticker = (name as string).startsWith('sticker:') && (name as string).slice(8);
      if (sticker) return t.stickers().includes(sticker) ? s.simSeconds : false;
      return (s[name as string] ?? 0) >= (value as number) ? s.simSeconds : false;
    },
    [stat, target] as const,
    { polling: 'raf', timeout: 240_000 },
  );
  console.log(JSON.stringify({ query, stat, value: target, simSeconds: await at.jsonValue() }));
});
