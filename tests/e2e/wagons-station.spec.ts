import { expect, test } from '@playwright/test';
import { openGame, state, watchErrors } from './support';

/**
 * Le wagon de jouets en gare (addendum 0.3 §9) : à l'arrêt, des ballons s'envolent (et les
 * voyageurs sautent de joie) ; gare passée sans s'arrêter, un seul ballon s'échappe. Graine 11 :
 * la première gare vers 52 s (find-stat).
 */
const BASE = 'seed=11&nodepot&quality=0&weather=clear&session=3600&time=100&timescale=4';

test('jouets : à l’arrêt en gare, des ballons s’envolent du wagon', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, `${BASE}&autodrive=station&wagons=toys,passenger,toys`);
  await expect
    .poll(async () => (await state(page)).wagonToys!, { timeout: 100_000, intervals: [250] })
    .toBe(1);
  // Les deux wagons de jouets lâchent leurs ballons, à tour de rôle.
  await expect
    .poll(async () => (await state(page)).toyBalloons!, { timeout: 10_000, intervals: [100] })
    .toBeGreaterThanOrEqual(6);
  const s = await state(page);
  expect(s.speed).toBe(0);
  expect(s.wagonToysPass).toBe(0);
  expect(errors).toEqual([]);
});

test('jouets : gare passée sans s’arrêter, un seul ballon s’échappe', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, `${BASE}&autodrive&wagons=toys,toys`);
  await expect
    .poll(async () => (await state(page)).wagonToysPass!, { timeout: 100_000, intervals: [250] })
    .toBe(1);
  await expect
    .poll(async () => (await state(page)).toyBalloons!, { timeout: 10_000, intervals: [100] })
    .toBe(1);
  expect((await state(page)).wagonToys).toBe(0);
  expect(errors).toEqual([]);
});
