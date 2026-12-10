import { expect, test, type Page } from '@playwright/test';
import { BIOMES } from '../../src/world/biomeIds';
import { state, watchErrors } from './support';

/**
 * Le pays des Bonbons (addendum 0.4, jalon E) : une sauvegarde où le train a déjà vu la mer et
 * le désert (sans la surprise). Sur la voie, la carte de la surprise `candyLand` dure 5 s ; puis
 * le premier aiguillage généré propose Bonbons ; l'enfant le choisit, le train y entre.
 */
const CANDY = BIOMES.indexOf('candy');
const SCENE = '/?debug&seed=7&nodepot&quality=0&time=100&autodrive&timescale=6&session=3600';

const cinematic = (page: Page) => page.evaluate(() => window.__tchou!.surprise());
const seen = (page: Page): Promise<string[]> =>
  page.evaluate(
    () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').progress?.biomesSeen ?? [],
  );

test('mer et désert vus : la carte de la surprise, puis une branche vers Bonbons', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem(
      'petit-train.save',
      JSON.stringify({ progress: { biomesSeen: ['countryside', 'desert', 'sea'] } }),
    );
  });
  // La page note quand la carte paraît et s'en va (temps de la page) : la mesurer par relevés
  // la raccourcissait quand la machine est chargée (vue une seconde après son arrivée). On
  // observe `document` : à ce moment, `document.documentElement` n'existe pas encore.
  await page.addInitScript(() => {
    const times: [boolean, number][] = [];
    (window as unknown as { cardTimes: typeof times }).cardTimes = times;
    new MutationObserver((records) => {
      for (const r of records) {
        const el = r.target as HTMLElement;
        if (el.dataset?.testid !== 'surprise-card') continue;
        times.push([el.classList.contains('show'), performance.now()]);
      }
    }).observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['class'],
    });
  });
  await page.goto(SCENE);
  await page.waitForFunction(() => window.__tchou?.ready === true);

  // La cinématique dure 5 s de temps réel (interface), quel que soit `timescale`.
  await expect.poll(() => cinematic(page), { timeout: 20_000 }).toBe('candyLand');
  await expect(page.getByTestId('surprise-card')).toBeVisible();
  await expect.poll(() => cinematic(page), { timeout: 30_000 }).toBeNull();
  await expect(page.getByTestId('surprise-card')).toBeHidden();
  const times = await page.evaluate(
    () => (window as unknown as { cardTimes: [boolean, number][] }).cardTimes,
  );
  const shown = times.find(([on]) => on)![1];
  const gone = times.find(([on, t]) => !on && t > shown)![1];
  expect((gone - shown) / 1000).toBeGreaterThan(4.5);
  expect((gone - shown) / 1000).toBeLessThan(6);

  // Le premier aiguillage généré ensuite (l'aiguillage 0, déjà là, n'est jamais rare).
  let side: 'ArrowLeft' | 'ArrowRight' | null = null;
  await expect
    .poll(
      async () => {
        const s = await state(page);
        if (s.pendingLeftBiome === CANDY) side = 'ArrowLeft';
        else if (s.pendingRightBiome === CANDY) side = 'ArrowRight';
        return side;
      },
      { timeout: 60_000, intervals: [250] },
    )
    .not.toBeNull();
  // L'aiguillage n'écoute qu'à l'approche (6 s avant la pointe) : on choisit la branche alors.
  await expect
    .poll(
      async () => {
        const s = await state(page);
        const ahead = s.pendingJunctionS! - s.frontS!;
        if (s.pendingJunctionS! > 0 && ahead < 60) await page.keyboard.press(side!);
        return s.pendingJunctionS! > 0 && ahead < 60;
      },
      { timeout: 60_000, intervals: [250] },
    )
    .toBe(true);
  await expect.poll(() => seen(page), { timeout: 60_000, intervals: [500] }).toContain('candy');
  expect((await state(page)).drawCalls!).toBeLessThan(250);
  expect(errors).toEqual([]);
});
