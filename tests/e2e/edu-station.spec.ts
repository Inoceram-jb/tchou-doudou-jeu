import { expect, test } from '@playwright/test';
import { openGame, state, voice, waitSim, watchErrors } from './support';

/** Critère M5 (GDD §13) : la gare, arrêt au quai et passagers comptés (séparé d'edu.spec.ts). */
test('gare : s’arrêter au quai fait monter les passagers, comptés, puis « En voiture ! »', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=11&quality=0&nodepot&timescale=4');
  // Deux crans : le second appui passe la fenêtre anti-martèlement (250 ms simulées).
  await page.keyboard.press('ArrowUp');
  await waitSim(page, 0.3);
  await page.keyboard.press('ArrowUp');
  // Jusqu'au quai de la première gare, puis on freine.
  await expect
    .poll(
      async () => {
        const s = await state(page);
        return s.stationAheadS! > 0 && s.frontS! >= s.stationAheadS! + 2;
      },
      { timeout: 150_000, intervals: [200] },
    )
    .toBe(true);
  await page.keyboard.press('ArrowDown');
  await waitSim(page, 0.3);
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => (await state(page)).speed!, { timeout: 60_000 }).toBe(0);
  // La vue de la gare : on voit les voyageurs monter (retour de recette M7).
  await expect
    .poll(async () => (await state(page)).stationView!, { timeout: 30_000 })
    .toBeGreaterThan(0.5);
  await expect
    .poll(async () => (await voice(page)).includes('allAboard'), { timeout: 90_000 })
    .toBe(true);
  // Le train s'est rangé le long des passagers, puis la vue choisie revient.
  expect((await state(page)).speed!).toBe(0);
  await expect.poll(async () => (await state(page)).stationView!, { timeout: 30_000 }).toBe(0);
  const said = await voice(page);
  expect(said).toContain('n1');
  expect(said.some((k) => k.startsWith('passengers_'))).toBe(true);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('petit-train.save')!));
  await expect
    .poll(async () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').progress?.stations,
      ),
    )
    .toBe(1);
  expect(saved).toBeTruthy();
  // On repart.
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await state(page)).speed!, { timeout: 60_000 }).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});
