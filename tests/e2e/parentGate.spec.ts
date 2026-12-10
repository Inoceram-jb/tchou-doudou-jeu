import { expect, test, type Page } from '@playwright/test';
import {
  gateSum,
  holdPad,
  installFakePad,
  PAD,
  releasePad,
  solveGate,
  tapPad,
  waitSim,
  watchErrors,
} from './support';

/**
 * L'invite du parent (addendum 0.1.1 §P3) : une addition avant le menu parent, au clavier ou à
 * la manette (roue de chiffres), jamais de choix multiple ; 3 erreurs : nouvelle addition et
 * 30 s d'attente. Puis le menu parent se règle à la croix (GDD §3.5).
 */
const VIEW_MENU = { pressed: [PAD.VIEW, PAD.MENU] };

const saved = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}'));

test('à la manette : View + Menu, la roue de chiffres, la croix règle, B ferme', async ({
  page,
}) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await installFakePad(page);
  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  // La manette devient J1 (A), puis View + Menu maintenus 3 s.
  await tapPad(page, PAD.A);
  await holdPad(page, VIEW_MENU);
  // L'accord se compte en temps simulé (plus lent que le réel sans GPU).
  await expect(page.getByTestId('parent-gate')).toBeVisible({ timeout: 20_000 });
  await releasePad(page, VIEW_MENU);
  await waitSim(page, 0.3);
  // L'addition à la roue : ↑/↓ le chiffre (de 0, ↓ donne 9), → la position, A valide.
  const sum = await gateSum(page);
  for (const [i, digit] of [Math.floor(sum / 10), sum % 10].entries()) {
    if (i > 0) await tapPad(page, PAD.DPAD_RIGHT);
    const up = digit <= 5;
    for (let n = 0; n < (up ? digit : 10 - digit); n++)
      await tapPad(page, up ? PAD.DPAD_UP : PAD.DPAD_DOWN);
  }
  await expect(page.getByTestId('gate-wheel')).toHaveText(String(sum));
  await tapPad(page, PAD.A);
  await expect(page.getByTestId('parent-menu')).toBeVisible();
  // Le premier réglage choisi est le volume général : → l'augmente d'un cran.
  await expect(page.getByTestId('parent-volume-master')).toHaveClass(/pad-focus/);
  await tapPad(page, PAD.DPAD_RIGHT);
  // ↓ : la musique ; ← la baisse d'un cran.
  await tapPad(page, PAD.DPAD_DOWN);
  await expect(page.getByTestId('parent-volume-music')).toHaveClass(/pad-focus/);
  await tapPad(page, PAD.DPAD_LEFT);
  await expect
    .poll(async () => {
      const v = (await saved(page)).settings?.volumes;
      return v && [v.master, v.music];
    })
    .toEqual([0.9, 0.5]);
  // B ferme ; le train n'a pas bougé (A et la croix servaient au menu).
  await tapPad(page, PAD.B);
  await expect(page.getByTestId('parent-menu')).toBeHidden();
  expect(errors).toEqual([]);
});

test('sans la bonne addition, pas de menu parent : 3 erreurs, 30 s d’attente', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await page.clock.install();
  await page.goto('/?debug&seed=3&quality=0&nodepot');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  const menu = page.getByTestId('parent-menu');
  const gate = page.getByTestId('parent-gate');
  const answer = page.getByTestId('gate-answer');
  const message = page.getByTestId('gate-message');
  await page.keyboard.press('Control+KeyP');
  const sum = await gateSum(page);
  await expect(menu).toBeHidden();
  // Échap ferme l'invite ; rouverte, c'est la même addition.
  await answer.press('Escape');
  await expect(gate).toBeHidden();
  await waitSim(page, 1.1);
  await page.keyboard.press('Control+KeyP');
  expect(await gateSum(page)).toBe(sum);
  for (let i = 0; i < 2; i++) {
    await answer.fill(String(sum + 1));
    await answer.press('Enter');
    await expect(message).toContainText('pas le bon résultat');
  }
  await answer.fill(String(sum - 1));
  await answer.press('Enter');
  await expect(message).toContainText('dans 30 s');
  await expect(answer).toBeDisabled();
  await expect(menu).toBeHidden();
  // 30 s plus tard (horloge de la page), une nouvelle addition.
  await page.clock.fastForward(30_000);
  await expect(answer).toBeEnabled();
  expect(await gateSum(page)).not.toBe(sum);
  await solveGate(page);
  expect(errors).toEqual([]);
});
