import { expect, test, type Page } from '@playwright/test';
import { openGame, state, voice, waitSim, watchErrors } from './support';

/** Clic au point (coordonnées normalisées −1 à 1) de l'écran. */
async function clickAt(page: Page, p: { x: number; y: number }): Promise<void> {
  const size = page.viewportSize()!;
  await page.mouse.click(((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height);
}

/** Où cliquer pour toucher cet astre (rien devant, pas sous le HUD). */
async function target(page: Page, body: 'moon' | 'sun'): Promise<{ x: number; y: number }> {
  let at: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        at = await page.evaluate((b) => window.__tchou!.screenTarget(b), body);
        return at !== null;
      },
      { timeout: 30_000 },
    )
    .toBe(true);
  return at!;
}

const touches = (page: Page) => page.evaluate(() => [...window.__tchou!.touches]);

test('de nuit, le copilote clique sur la Lune : « Bonne nuit ! » et des étoiles filantes', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openGame(page, 'seed=11&quality=0&nodepot&time=480&copilot=keyboard');
  expect((await state(page)).showerStars).toBe(0);
  const moon = await target(page, 'moon');
  await clickAt(page, moon);
  await expect.poll(() => touches(page)).toContain('moon');
  const goodnights = async () => (await voice(page)).filter((k) => k === 'moonGoodnight');
  expect(await goodnights()).toHaveLength(1);
  // Tout de suite après (moins de 10 s) : la Lune est touchée, mais ne redit rien.
  await clickAt(page, await target(page, 'moon'));
  await expect.poll(() => touches(page)).toContain('moon:wait');
  // 3 à 5 étoiles filantes, l'une après l'autre (1,6 s entre deux).
  await expect
    .poll(async () => (await state(page)).showerStars, { timeout: 60_000 })
    .toBeGreaterThanOrEqual(3);
  await waitSim(page, 0.5);
  expect(await goodnights()).toHaveLength(1);
  // Pas de Soleil la nuit.
  expect(await page.evaluate(() => window.__tchou!.screenTarget('sun'))).toBeNull();
  expect(errors).toEqual([]);
});
