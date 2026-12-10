import { expect, test } from '@playwright/test';
import { waitSim } from './support';

type State = Record<string, number>;

/** Critères M2 (GDD §13) : aiguillage sélectionnable, bulle du HUD, choix appliqué. */
test('aiguillage : la bulle apparaît, → choisit la voie de droite, le train la prend', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/?debug&nodepot&seed=4242&timescale=2');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  // Vitesse moyenne : deux appuis sur ↑.
  await page.keyboard.press('ArrowUp');
  await waitSim(page, 0.3);
  await page.keyboard.press('ArrowUp');

  const bubble = page.locator('.hud.show-junction');
  await expect(bubble).toHaveCount(1, { timeout: 60_000 });
  await expect(page.locator('.junction-arrow[data-side="left"].selected')).toHaveCount(1);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.junction-arrow[data-side="right"].selected')).toHaveCount(1);

  const state = () => page.evaluate(() => window.__tchou!.state() as State);
  await expect.poll(async () => (await state()).junctionsPassed, { timeout: 30_000 }).toBe(1);
  expect((await state()).lastChoice).toBe(1);
  await expect(bubble).toHaveCount(0);
  expect(errors).toEqual([]);
});
