// Relevé de compteurs de `window.__tchou.state()` en temps simulé : une ligne par pas de `every`
// secondes, jusqu'à `until` secondes (les dauphins le long des îles, retour de test sur la 0.4 D).
// Le jeu tourne à vitesse normale (ou `timescale=`) et l'état est relu à chaque image.
//
//   node --experimental-strip-types scripts/watch-stats.ts "<requête>" <compteurs,…> [until=60] [every=2]
//   ex. : scripts/watch-stats.ts "seed=7&biome=sea&nodepot&event=dolphins&autodrive" dolphins,dolphinJumps
import { withDevPage } from './lib/devPage.ts';

const [query, keys, rawUntil, rawEvery] = process.argv.slice(2);
if (!query || !keys) {
  console.error('usage : watch-stats.ts "<requête>" <compteurs,…> [until=60] [every=2]');
  process.exit(1);
}
const names = keys.split(',');
const until = Number(rawUntil ?? 60);
const every = Number(rawEvery ?? 2);

await withDevPage({ width: 640, height: 360 }, async (page, base) => {
  await page.goto(`${base}/?debug&quality=0&session=3600&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  console.log(['t', ...names].join('\t'));
  for (let t = every; t <= until; t += every) {
    const row = await page.waitForFunction(
      ([at, wanted]) => {
        const s = window.__tchou!.state();
        if ((s.simSeconds ?? 0) < (at as number)) return false;
        return [s.simSeconds, ...(wanted as string[]).map((k) => s[k] ?? '-')];
      },
      [t, names] as const,
      { polling: 'raf', timeout: 240_000 },
    );
    const [sim, ...values] = (await row.jsonValue()) as (number | string)[];
    console.log([Number(sim).toFixed(1), ...values].join('\t'));
  }
});
