import { expect, test, type Page } from '@playwright/test';
import { state, voice, waitSim, watchErrors } from './support';

/**
 * Addendum 0.8.1, B : le Père Noël, événement rare de la nuit du jeu, du 7 décembre au 7 janvier.
 * La graine 8 le fait venir dès la première nuit (24 s après son début), la Lune dans l'image
 * (vue de poursuite, train arrêté). `time=390` : juste avant la nuit (≈ 395 s).
 */
const NIGHT_START = 'seed=8&nodepot&quality=0&time=390&timescale=16';

async function openAt(page: Page, date: string, query: string): Promise<void> {
  await page.clock.setFixedTime(new Date(date));
  await page.goto(`/?debug&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

const flights = async (page: Page): Promise<number> => (await state(page)).santaFlights ?? -1;

/** Clic au point (coordonnées normalisées −1 à 1) de l'écran. */
async function clickAt(page: Page, p: { x: number; y: number }): Promise<void> {
  const size = page.viewportSize()!;
  await page.mouse.click(((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height);
}

test('hors de la période (15 mars), il ne vient jamais, même la nuit où il serait venu', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openAt(page, '2027-03-15T19:00:00', NIGHT_START);
  // La nuit commence, la Lune se lève, le moment où il serait passé est dépassé (≈ 420 s).
  await expect
    .poll(async () => (await state(page)).dayTime ?? 0, { timeout: 90_000 })
    .toBeGreaterThan(470);
  expect(await flights(page)).toBe(0);
  expect(await voice(page)).not.toContain('santaMerryChristmas');
  expect(errors).toEqual([]);
});

test('pendant la période (20 décembre), il passe la nuit : grelots, « Joyeux Noël ! »', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openAt(page, '2026-12-20T19:00:00', NIGHT_START);
  await expect.poll(() => flights(page), { timeout: 90_000 }).toBe(1);
  const s = await state(page);
  expect(s.dayTime).toBeGreaterThan(400);
  expect(s.nightness).toBeGreaterThan(0.5);
  await expect.poll(() => voice(page), { timeout: 30_000 }).toContain('santaMerryChristmas');
  expect(errors).toEqual([]);
});

test('?event=santa, à toute date : il répond au sifflet et au doigt', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await openAt(
    page,
    '2027-07-14T12:00:00',
    'seed=8&nodepot&quality=0&time=480&event=santa&copilot=keyboard',
  );
  await expect.poll(async () => (await state(page)).santa, { timeout: 60_000 }).toBe(1);
  await expect.poll(() => voice(page), { timeout: 30_000 }).toContain('santaMerryChristmas');
  // Le sifflet (Espace) : « Ho ! Ho ! Ho ! » juste après.
  await page.keyboard.press('Space');
  await expect.poll(() => voice(page), { timeout: 30_000 }).toContain('santaHoHoHo');
  // Au doigt (souris du copilote) : il répond aussi.
  let target: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        target = await page.evaluate(() => window.__tchou!.screenTarget('santa'));
        return target !== null;
      },
      { timeout: 30_000, intervals: [100] },
    )
    .toBe(true);
  await clickAt(page, target!);
  await expect
    .poll(() => page.evaluate(() => [...window.__tchou!.touches]))
    .toContain('line:santaHoHoHo');
  await waitSim(page, 1);
  expect(errors).toEqual([]);
});
