// Instants remarquables d'une seed en conduite automatique, pour régler `advance=` des scènes
// figées (tests/visual/scenes.ts) : approche du premier aiguillage (bulle du HUD), de la
// première gare, passage de la première borne (réplique `n<chiffre>`, au pas de logique
// près), et l'avant du train à 20 m du premier passage à niveau. Temps simulé, indépendant de
// la machine. `query` : paramètres en plus (`biome=city&wagons=cars`).
//
//   node --experimental-strip-types scripts/find-moments.ts [seed] [query]
import { withDevPage } from './lib/devPage.ts';

const seed = Number(process.argv[2] ?? 7);
const query = process.argv[3] ? `&${process.argv[3]}` : '';
/** Distance (m) au quai à partir de laquelle la gare est « en vue ». */
const STATION_IN_SIGHT = 45;
/** Distance (m) de l'avant du train au passage à niveau (`nextFeatureKind` 3). */
const CROSSING_AHEAD = 20;
const CROSSING_KIND = 3;

declare global {
  interface Window {
    __milestoneAt?: number;
  }
}

await withDevPage({ width: 640, height: 360 }, async (page, base) => {
  // La réplique du chiffre est notée dans le pas de logique de l'annonce : l'heure y est exacte.
  // Le relais est posé dès la création de `__tchou` (sinon, à ×16, la 1re borne passe avant).
  await page.addInitScript(() => {
    let hook: Window['__tchou'];
    Object.defineProperty(window, '__tchou', {
      configurable: true,
      get: () => hook,
      set: (value: Window['__tchou']) => {
        hook = value;
        const log = value?.voice;
        if (!log) return;
        const push = log.push.bind(log);
        log.push = (...keys: string[]) => {
          if (window.__milestoneAt === undefined && keys.some((k) => /^n\d+$/.test(k))) {
            window.__milestoneAt = hook!.state().simSeconds;
          }
          return push(...keys);
        };
      },
    });
  });
  await page.goto(
    `${base}/?debug&seed=${seed}&quality=4&autodrive&timescale=16&session=3600${query}`,
  );
  await page.waitForFunction(() => window.__tchou?.ready === true, null, { timeout: 120_000 });
  let junction: number | null = null;
  let station: number | null = null;
  let milestone: number | null = null;
  let crossing: number | null = null;
  const deadline = Date.now() + 240_000;
  const pending = () => [junction, station, milestone, crossing].includes(null);
  while (pending() && Date.now() < deadline) {
    milestone = await page.evaluate(() => window.__milestoneAt ?? null);
    const { s, bubble } = await page.evaluate(() => ({
      s: window.__tchou!.state(),
      bubble: document.querySelector('.hud.show-junction') !== null,
    }));
    if (junction === null && bubble) junction = s.simSeconds ?? null;
    const ahead = (s.stationAheadS ?? 0) - (s.frontS ?? 0);
    if (station === null && (s.stationAheadS ?? 0) > 0 && ahead < STATION_IN_SIGHT) {
      station = s.simSeconds ?? null;
    }
    const toCrossing = (s.nextFeatureS ?? 0) - (s.frontS ?? 0);
    if (crossing === null && s.nextFeatureKind === CROSSING_KIND && toCrossing < CROSSING_AHEAD) {
      crossing = s.simSeconds ?? null;
    }
    await page.waitForTimeout(100);
  }
  console.log(JSON.stringify({ seed, junction, station, milestone, crossing }));
});
