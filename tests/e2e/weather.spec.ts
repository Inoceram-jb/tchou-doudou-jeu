import { expect, test, type Page } from '@playwright/test';
import { openGame, state, voice, waitSim, watchErrors } from './support';

/** Phases de la météo dans `state().weather` (`WEATHER_PHASES`). */
const CLEAR = 0;
const SHOWER = 2;

const weather = async (page: Page) => {
  const s = await state(page);
  return {
    phase: s.weather,
    cover: s.weatherCover,
    rain: s.rain,
    snow: s.snow,
    showers: s.showers,
    drops: s.precipitation,
  };
};

/** Attend le plein de l'averse (ce qui tombe à son maximum). */
async function fullShower(page: Page, kind: 'rain' | 'snow'): Promise<void> {
  await expect
    .poll(async () => (await weather(page))[kind], { timeout: 60_000 })
    .toBeGreaterThan(0.95);
}

test('`?weather=rain` : le ciel se couvre, il pleut, l’averse finit et la partie continue', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&quality=0&nodepot&autodrive&weather=rain&timescale=16');
  await fullShower(page, 'rain');
  const wet = await weather(page);
  expect(wet.phase).toBe(SHOWER);
  expect(wet.cover).toBe(1);
  expect(wet.snow).toBe(0);
  expect(wet.showers).toBe(1);
  // Des gouttes à l'écran, et la réplique des premières gouttes (une seule fois).
  expect(wet.drops).toBeGreaterThan(100);
  expect((await voice(page)).filter((k) => k === 'rainStarts')).toHaveLength(1);

  // L'averse dure 60 à 90 s, puis le ciel se découvre : plus rien ne tombe.
  await expect.poll(async () => (await weather(page)).phase, { timeout: 90_000 }).toBe(CLEAR);
  const dry = await weather(page);
  expect(dry).toMatchObject({ cover: 0, rain: 0, snow: 0, drops: 0, showers: 1 });

  // La partie continue : le train roule toujours.
  const before = (await state(page)).frontS ?? 0;
  await waitSim(page, 3);
  expect((await state(page)).frontS).toBeGreaterThan(before + 5);
  expect(errors).toEqual([]);
});

test('en ville sous la pluie : des parapluies, puis un arc-en-ciel à l’éclaircie', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&quality=0&nodepot&autodrive&biome=city&weather=rain&timescale=8');
  await fullShower(page, 'rain');
  // Les piétons et les enfants ont ouvert leur parapluie : un seul maillage pour tous.
  await expect
    .poll(async () => (await state(page)).umbrellas, { timeout: 30_000 })
    .toBeGreaterThan(0);
  const wet = await state(page);
  expect(wet.umbrellas).toBeLessThanOrEqual(wet.agents ?? 0);
  expect(wet.rainbow).toBe(0);

  // L'éclaircie : l'arche apparaît devant le train, la voix le dit une fois.
  await expect.poll(async () => (await state(page)).rainbow, { timeout: 90_000 }).toBe(1);
  expect((await voice(page)).filter((k) => k === 'rainbowAfterRain')).toHaveLength(1);
  // Le ciel clair revenu, tous les parapluies sont rangés.
  await expect.poll(async () => (await weather(page)).phase, { timeout: 60_000 }).toBe(CLEAR);
  await expect.poll(async () => (await state(page)).umbrellas, { timeout: 30_000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('`?weather=snow` : des flocons, sans pluie ; `?weather=clear` : rien du tout', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=7&quality=0&nodepot&autodrive&weather=snow&timescale=16');
  await fullShower(page, 'snow');
  const snowy = await weather(page);
  expect(snowy.rain).toBe(0);
  expect(snowy.drops).toBeGreaterThan(100);
  expect(await voice(page)).toContain('snowStarts');
  expect(await voice(page)).not.toContain('rainStarts');

  await openGame(page, 'seed=7&quality=0&nodepot&autodrive&weather=clear&timescale=16');
  await waitSim(page, 30);
  expect(await weather(page)).toMatchObject({ phase: CLEAR, cover: 0, drops: 0, showers: 0 });
  expect(errors).toEqual([]);
});
