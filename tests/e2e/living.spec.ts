import { expect, test, type Page } from '@playwright/test';

/**
 * Critères M4 (GDD §6, plan M4) : le monde vit (agents qui réagissent au sifflet, vache sur
 * la voie qui n'est jamais un blocage), la nuit se voit (phare, lucioles en forêt) et les
 * budgets tiennent partout (< 250 draw calls, < 400 k triangles, ombres comprises).
 */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

const state = (page: Page) => page.evaluate(() => window.__tchou!.state());

/** Attend `seconds` de temps simulé (le cloud rend ≈ 3 images/s). */
async function waitSim(page: Page, seconds: number): Promise<void> {
  const t0 = (await state(page)).simSeconds!;
  await expect
    .poll(async () => (await state(page)).simSeconds!, { timeout: 90_000 })
    .toBeGreaterThan(t0 + seconds);
}

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?debug&seed=11&nodepot&quality=0&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

for (const biome of ['countryside', 'forest', 'mountain', 'city'] as const) {
  test(`budgets la nuit (${biome}) : < 250 draw calls, < 400 k triangles`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = watchErrors(page);
    await open(page, `biome=${biome}&time=500&autodrive&timescale=4`);
    await waitSim(page, 12);
    const s = await state(page);
    expect(s.nightness).toBeGreaterThan(0.9);
    expect(s.headlights).toBe(1);
    expect(s.drawCalls).toBeLessThan(250);
    expect(s.triangles).toBeLessThan(400_000);
    if (biome === 'forest') expect(s.fireflies).toBe(1);
    else expect(s.fireflies).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('passage à niveau : la cloche sonne quand les feux clignotent, puis se tait', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const errors = watchErrors(page);
  await open(page, 'biome=city&time=100&autodrive&timescale=8&session=3600');
  await expect
    .poll(async () => (await state(page)).crossingBells!, { timeout: 200_000, intervals: [250] })
    .toBeGreaterThan(2);
  const during = (await state(page)).crossingBells!;
  // Le train s'éloigne : au bout d'un moment, plus rien jusqu'au passage suivant.
  await expect
    .poll(
      async () => {
        const a = (await state(page)).crossingBells!;
        await waitSim(page, 3);
        return (await state(page)).crossingBells! === a;
      },
      { timeout: 120_000, intervals: [100] },
    )
    .toBe(true);
  expect((await state(page)).crossingBells!).toBeGreaterThanOrEqual(during);
  expect(errors).toEqual([]);
});

test('le jour, budgets en ville (le biome le plus chargé)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, 'biome=city&time=100&autodrive&timescale=4');
  await waitSim(page, 12);
  const s = await state(page);
  expect(s.nightness).toBe(0);
  expect(s.headlights).toBe(0);
  expect(s.drawCalls).toBeLessThan(250);
  expect(s.triangles).toBeLessThan(400_000);
  expect(errors).toEqual([]);
});

test('sifflet : les animaux autour réagissent', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, 'biome=countryside&time=100&timescale=4');
  await expect.poll(async () => (await state(page)).agents!).toBeGreaterThan(0);
  await page.keyboard.press('Space');
  await expect
    .poll(async () => (await state(page)).reactions!, { timeout: 20_000 })
    .toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('vache sur la voie : le train s’arrête devant elle, un coup de sifflet et on repart', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors = watchErrors(page);
  await open(page, 'biome=countryside&time=100&event=cowOnTrack&autodrive&timescale=4');
  await expect.poll(async () => (await state(page)).cowOnTrack, { timeout: 60_000 }).toBe(1);
  await expect.poll(async () => (await state(page)).speed!, { timeout: 90_000 }).toBeLessThan(0.05);
  expect((await state(page)).cowOnTrack).toBe(1);
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).cowOnTrack, { timeout: 60_000 }).toBe(0);
  await expect.poll(async () => (await state(page)).speed!, { timeout: 60_000 }).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('qualité : sans ombres (niveau 2), moins de draw calls', async ({ page }) => {
  test.setTimeout(120_000);
  await open(page, 'biome=countryside&time=100&timescale=4');
  await waitSim(page, 4);
  const full = (await state(page)).drawCalls!;
  await page.goto('/?debug&seed=11&nodepot&quality=2&biome=countryside&time=100&timescale=4');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await waitSim(page, 4);
  const light = await state(page);
  expect(light.quality).toBe(2);
  expect(light.drawCalls!).toBeLessThan(full);
});
