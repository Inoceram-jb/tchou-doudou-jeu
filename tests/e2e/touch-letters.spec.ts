import { expect, test } from '@playwright/test';
import { drag, state, tap, voice, waitSim, watchErrors } from './support';

/**
 * 0.9 D1 (maquette validée) : au dépôt, au doigt, la rangée des lettres sous les pots. La
 * lettre touchée va sur le dernier wagon-lettres ; trop longue, la rangée défile au doigt, et un
 * glissé ne change pas la lettre. À la taille du Motorola (le plus petit écran).
 */
test.use({ hasTouch: true, viewport: { width: 654, height: 265 } });

/** Basile, son prénom et 14 lettres de l'alphabet : 20 lettres ; le dernier wagon porte S. */
const SAVE = {
  settings: { playerName: 'Basile' },
  progress: { nameLetters: [...'BASILE'], alphabet: [...'CDFGHJKMNOPQRT'] },
  train: {
    loco: 'steam',
    wagons: [
      { kind: 'logs', color: 'apple' },
      { kind: 'letters', color: 'sky', letter: 'S' },
    ],
  },
};

test('rangée des lettres : toucher une lettre, faire défiler, partir avec', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.addInitScript((save) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('petit-train.save', save);
  }, JSON.stringify(SAVE));
  await page.goto('/?debug&quality=0&controls=touch&seed=7');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await state(page)).depotStep).toBe(1);

  // Le dernier wagon porte S : la rangée l'entoure ; 20 lettres ne tiennent pas (fondu à droite).
  const row = page.getByTestId('touch-letters');
  const ringed = row.locator('.touch-letter.on');
  await expect(row).toBeVisible();
  await expect(ringed).toHaveAttribute('data-letter', 'S');
  await expect(row).toHaveClass(/fade-right/);
  await expect(row).not.toHaveClass(/fade-left/);

  // La lettre touchée va sur le dernier wagon ; la voix la dit.
  await tap(page, row.locator('[data-letter="L"]'));
  await expect(ringed).toHaveAttribute('data-letter', 'L');
  expect(await voice(page)).toContain('letter_L');

  // Glisser vers la gauche fait défiler, sans toucher de lettre ; le fondu passe des deux côtés.
  const track = row.locator('.touch-letters-track');
  const box = (await track.boundingBox())!;
  const y = box.y + box.height / 2;
  const cdp = await page.context().newCDPSession(page);
  const swipeLeft = () =>
    drag(cdp, { x: box.x + box.width * 0.85, y }, { x: box.x + box.width * 0.15, y });
  await swipeLeft();
  await expect.poll(() => track.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
  await expect(row).toHaveClass(/fade-left/);
  await waitSim(page, 0.5);
  await expect(ringed).toHaveAttribute('data-letter', 'L');

  // Au bout de la rangée, la dernière lettre se touche ; plus de fondu à droite.
  await swipeLeft();
  await expect(row).not.toHaveClass(/fade-right/);
  await tap(page, row.locator('[data-letter="T"]'));
  await expect(ringed).toHaveAttribute('data-letter', 'T');

  // On part : le train de la voie porte la lettre choisie.
  await tap(page, page.locator('.hud-button-y'));
  await expect
    .poll(() => page.evaluate(() => window.__tchou!.screen()), { timeout: 30_000 })
    .toBe('world');
  expect(await page.evaluate(() => window.__tchou!.trainConfig())).toMatchObject({
    wagons: [{ kind: 'logs' }, { kind: 'letters', letter: 'T' }],
  });
  expect(errors).toEqual([]);
});
