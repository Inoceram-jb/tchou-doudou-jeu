import { expect, test } from '@playwright/test';
import { openGame, state, watchErrors } from './support';

/**
 * Événements de wagons (addendum 0.3 §8 et §9) : `?wagons=` compose le train pour la partie, le
 * wagon bétail répond aux bêtes du pré, le porte-voitures aux voitures du passage à niveau, la
 * citerne arrose. Le wagon de jouets en gare : `wagons-station.spec.ts`.
 */
const BASE = 'seed=11&nodepot&autodrive&quality=0&weather=clear&session=3600&time=100';

test('bétail : près du troupeau, la bête appelle et le wagon répond en sautant', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, `${BASE}&biome=countryside&event=herd&timescale=4&wagons=cattle`);
  const config = await page.evaluate(() => window.__tchou!.trainConfig());
  expect(config.wagons.map((w) => w.kind)).toEqual(['cattle']);
  await expect
    .poll(async () => (await state(page)).wagonHops!, { timeout: 100_000, intervals: [250] })
    .toBeGreaterThanOrEqual(2);
  const s = await state(page);
  expect(s.wagonCattle).toBeGreaterThanOrEqual(1);
  expect(s.wagonCars).toBe(0);
  // La sauvegarde garde le train d'avant (`?wagons=` ne vaut que pour la partie).
  const saved = await page.evaluate(() => localStorage.getItem('petit-train.save'));
  expect(saved ?? '').not.toContain('"cattle"');
  expect(errors).toEqual([]);
});

test('porte-voitures : au passage à niveau, les voitures klaxonnent et le wagon répond', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  // Graine 11 en ville : le premier passage à niveau vers 11 s (find-moments).
  await openGame(page, `${BASE}&biome=city&timescale=4&wagons=passenger,cars`);
  await expect
    .poll(async () => (await state(page)).crossingCars!, { timeout: 60_000, intervals: [250] })
    .toBeGreaterThan(0);
  await expect
    .poll(async () => (await state(page)).wagonCars!, { timeout: 90_000, intervals: [250] })
    .toBeGreaterThanOrEqual(1);
  await expect
    .poll(async () => (await state(page)).wagonHops!, { timeout: 30_000, intervals: [250] })
    .toBeGreaterThanOrEqual(1);
  expect((await state(page)).wagonCattle).toBe(0);
  expect(errors).toEqual([]);
});

test('citerne : en campagne, elle arrose et des fleurs poussent au bord de la voie', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  // Graine 11 en campagne : la première fleur vers 15 s (find-stat).
  await openGame(page, `${BASE}&biome=countryside&timescale=4&wagons=tank`);
  await expect
    .poll(async () => (await state(page)).wagonTank!, { timeout: 90_000, intervals: [250] })
    .toBeGreaterThanOrEqual(1);
  await expect
    .poll(async () => (await state(page)).flowers!, { timeout: 30_000, intervals: [250] })
    .toBeGreaterThanOrEqual(4);
  expect(errors).toEqual([]);
});
