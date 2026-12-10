import { expect, test, type Page } from '@playwright/test';
import {
  installFakePad,
  openParentMenu,
  PAD,
  setPadConnected,
  state,
  tapPad,
  waitSim,
  watchErrors,
  XBOX_PAD,
} from './support';

/**
 * Critères M6 (GDD §11, §13) : deux manettes branchées, J1 et J2 sont distingués ; clavier +
 * souris en J2 avec une manette en J1, aucune interférence. Recette M6 : le copilote au
 * clavier a le pavé numérique et la souris, l'enfant garde les flèches et la gauche du clavier
 * (un clavier, deux joueurs). Plus : actions du copilote, recharges, clic sur le monde,
 * aiguillage avec la main d'aide, HUD et menu parent.
 */
/** Deux manettes Xbox branchées : la 0 (J1) et la 1 (copilote). */
const installPads = (page: Page) => installFakePad(page, XBOX_PAD, XBOX_PAD);

const copilot = (page: Page) => page.evaluate(() => window.__tchou!.copilot());
const actions = (page: Page) =>
  page.evaluate(() => window.__tchou!.actions.map((a) => `${a.slot}:${a.action}`));

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?debug&seed=11&quality=0&nodepot&${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
}

/** Clic au point (coordonnées normalisées −1 à 1) de l'écran. */
async function clickAt(page: Page, p: { x: number; y: number }): Promise<void> {
  const size = page.viewportSize()!;
  await page.mouse.click(((p.x + 1) / 2) * size.width, ((1 - p.y) / 2) * size.height);
}

test('deux manettes : J1 conduit, J2 est le copilote (GDD §13 M6)', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await installPads(page);
  await open(page, 'timescale=2&copilot=pad2');
  // La manette 0 appuie sur A : J1, le train part.
  await tapPad(page, PAD.A, 0);
  await expect.poll(async () => (await state(page)).notch).toBe(1);
  expect((await copilot(page)).present).toBe(false);
  await expect(page.getByTestId('copilot-hud')).toHaveClass(/waiting/);
  // La manette 1 appuie sur la croix ↑ : elle devient J2 et une montgolfière apparaît.
  await tapPad(page, PAD.DPAD_UP, 1);
  await expect.poll(async () => (await copilot(page)).p2Pad).toBe(1);
  await expect.poll(async () => (await state(page)).flyers).toBeGreaterThan(0);
  await expect(page.getByTestId('copilot-hud')).not.toHaveClass(/waiting/);
  // A et B de J2 ne touchent pas au train : défi « Où est… ? » plutôt qu'accélérer.
  await tapPad(page, PAD.A, 1);
  await tapPad(page, PAD.B, 1);
  expect((await state(page)).notch).toBe(1);
  const log = await actions(page);
  expect(log).toContain('P2:COPILOT_BALLOON');
  expect(log).toContain('P2:COPILOT_WHERE');
  expect(log).toContain('P2:COPILOT_COUNT');
  expect(log.filter((a) => a.startsWith('P2:')).some((a) => /ACCELERATE|BRAKE/.test(a))).toBe(
    false,
  );
  // Y de J2 : l'heure avance.
  await tapPad(page, PAD.Y, 1);
  await expect.poll(async () => (await state(page)).fastForward).toBe(1);
  // Avec la manette 2, la souris n'est pas au copilote : cliquer une pastille ne fait rien.
  const box = await page.locator('.copilot-slot[data-action="COPILOT_RAINBOW"]').boundingBox();
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
  await waitSim(page, 0.5);
  expect((await state(page)).rainbow).toBe(0);
  // J2 débranché : le train continue (seul J1 conduit) ; rebranché, il reprend sa place.
  await setPadConnected(page, false, 1);
  await waitSim(page, 0.8);
  expect((await state(page)).speed).toBeGreaterThan(1);
  await setPadConnected(page, true, 1);
  await expect.poll(async () => (await copilot(page)).p2Pad).toBe(1);
  expect(errors).toEqual([]);
});

test('pavé numérique + souris en J2, manette en J1 : aucune interférence (GDD §13 M6)', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await installPads(page);
  await open(page, 'timescale=2&copilot=keyboard');
  await expect(page.getByTestId('copilot-hud')).toBeVisible();
  // La manette fait partir le train.
  await tapPad(page, PAD.A, 0);
  await tapPad(page, PAD.A, 0);
  await expect.poll(async () => (await state(page)).notch).toBe(2);
  // Touches du copilote : arc-en-ciel (3), fête (4) ; le train garde son allure.
  await page.keyboard.press('Numpad3');
  await expect.poll(async () => (await state(page)).rainbow).toBe(1);
  await page.keyboard.press('Numpad4');
  await expect.poll(async () => (await state(page)).confetti).toBeGreaterThan(0);
  expect((await state(page)).notch).toBe(2);
  // Recharge : un second arc-en-ciel tout de suite est refusé.
  await page.keyboard.press('Numpad3');
  await expect(page.locator('.copilot-slot[data-action="COPILOT_RAINBOW"]')).toHaveClass(
    /charging/,
  );
  // Le clic touche le monde : un animal crie, le train sautille.
  for (const kind of ['animal', 'train'] as const) {
    let target: { x: number; y: number } | null = null;
    await expect
      .poll(
        async () => {
          target = await page.evaluate((k) => window.__tchou!.screenTarget(k), kind);
          return target !== null;
        },
        { timeout: 30_000 },
      )
      .toBe(true);
    // Chaque clic laisse une trace (`none` compris) : attendre la sienne avant le suivant.
    const before = await page.evaluate(() => window.__tchou!.touches.length);
    await clickAt(page, target!);
    await expect
      .poll(() => page.evaluate(() => window.__tchou!.touches.length))
      .toBeGreaterThan(before);
  }
  const touches = await page.evaluate(() => [...window.__tchou!.touches]);
  expect(touches.some((t) => t.startsWith('animal:'))).toBe(true);
  expect(touches).toContain('train');
  // Rien d'autre que des chiffres et des lettres isolés (badges du HUD copilote compris).
  const texts = await page.evaluate(() =>
    [...document.querySelectorAll('.copilot-hud *')]
      .map((e) => (e.childElementCount === 0 ? (e.textContent ?? '').trim() : ''))
      .filter((t) => t !== ''),
  );
  for (const t of texts) expect(/\p{L}\p{L}/u.test(t), t).toBe(false);
  expect(errors).toEqual([]);
});

test('un clavier, deux joueurs : flèches pour l’enfant, pavé numérique pour le copilote', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, 'timescale=2&copilot=keyboard');
  // L'enfant part avec ↑ (J1 au clavier, sans manette).
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => (await state(page)).notch).toBe(1);
  // Le parent : montgolfière (1), l'heure avance (8) ; Entrée du pavé n'ouvre pas le dépôt.
  await page.keyboard.press('Numpad1');
  await expect.poll(async () => (await state(page)).flyers).toBeGreaterThan(0);
  await page.keyboard.press('Numpad8');
  await expect.poll(async () => (await state(page)).fastForward).toBe(1);
  await page.keyboard.press('NumpadEnter');
  await waitSim(page, 0.5);
  expect((await state(page)).notch).toBe(1);
  const log = await actions(page);
  expect(log).toEqual(
    expect.arrayContaining(['P1:ACCELERATE', 'P2:COPILOT_BALLOON', 'P2:COPILOT_TIME']),
  );
  expect(log.some((a) => a.endsWith(':DEPOT'))).toBe(false);
  expect(log.filter((a) => a.startsWith('P1:')).some((a) => a.includes('COPILOT'))).toBe(false);
  // Les badges du HUD : les chiffres 1 à 9 du pavé (9 : la photo-souvenir).
  const keys = await page.locator('.copilot-key').allTextContents();
  expect(keys).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
  // L'enfant freine avec ↓ pendant que le parent fait la fête (4).
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Numpad4');
  await expect.poll(async () => (await state(page)).notch).toBe(0);
  await expect.poll(async () => (await state(page)).confetti).toBeGreaterThan(0);
  // Sans pavé numérique (portable) : un clic sur une pastille du HUD lance l'action.
  await page.locator('.copilot-slot[data-action="COPILOT_RAINBOW"]').click();
  await expect.poll(async () => (await state(page)).rainbow).toBe(1);
  expect(await actions(page)).toContain('P2:COPILOT_RAINBOW');
  expect(errors).toEqual([]);
});

test('une maison touchée clignote et la voix dit sa couleur', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, 'autodrive&timescale=2&copilot=keyboard&biome=countryside&seed=5');
  let target: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        target = await page.evaluate(() => window.__tchou!.screenTarget('house'));
        return target !== null;
      },
      { timeout: 60_000, intervals: [250] },
    )
    .toBe(true);
  await clickAt(page, target!);
  await expect
    .poll(async () => page.evaluate(() => window.__tchou!.touches.join(',')))
    .toMatch(/house:/);
  const touches = await page.evaluate(() => [...window.__tchou!.touches]);
  const [, color, name] = touches.find((t) => t.startsWith('house:'))?.split(':') ?? [];
  // Chaque bâtiment a son nom vocal (addendum 0.1.1, V1) : une grange est « la ferme ».
  expect(['house', 'building', 'farm', 'chalet', 'cabin']).toContain(name);
  if (color) {
    // Grange : rouge ; immeuble : la couleur de sa façade. La voix dit le nom du bâtiment.
    const voice = await page.evaluate(() => [...window.__tchou!.voice]);
    expect(voice.some((k) => k.startsWith(`${name}_`))).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('le clic agit sur toute la surface du curseur, pas sur un seul pixel', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, 'timescale=2&copilot=keyboard&biome=countryside');
  await page.keyboard.press('ArrowUp');
  let target: { x: number; y: number } | null = null;
  await expect
    .poll(
      async () => {
        target = await page.evaluate(() => window.__tchou!.screenTarget('animal'));
        return target !== null;
      },
      { timeout: 60_000, intervals: [100] },
    )
    .toBe(true);
  // 12 px à côté de l'animal : le coin du curseur le touche quand même.
  const size = page.viewportSize()!;
  await page.mouse.click(
    ((target!.x + 1) / 2) * size.width + 12,
    ((1 - target!.y) / 2) * size.height + 12,
  );
  await expect
    .poll(async () => page.evaluate(() => window.__tchou!.touches.join(',')))
    .toMatch(/animal:/);
  expect(errors).toEqual([]);
});

test('aiguillage : le copilote choisit, une petite main d’aide le montre', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await page.goto('/?debug&nodepot&seed=4242&timescale=2&autodrive&copilot=keyboard');
  await page.waitForFunction(() => window.__tchou?.ready === true);
  await expect(page.locator('.hud.show-junction')).toHaveCount(1, { timeout: 60_000 });
  await page.keyboard.press('NumpadDecimal');
  await expect(page.locator('.junction-arrow[data-side="right"].selected')).toHaveCount(1);
  await expect(page.locator('.hud.help-right')).toHaveCount(1);
  await expect.poll(async () => (await state(page)).junctionsPassed, { timeout: 30_000 }).toBe(1);
  expect((await state(page)).lastChoice).toBe(1);
  expect(errors).toEqual([]);
});

test('menu parent : le copilote se règle et se sauvegarde ; désactivé, son HUD est masqué', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  await open(page, 'timescale=2');
  await expect(page.getByTestId('copilot-hud')).toBeHidden();
  await openParentMenu(page);
  await page.getByTestId('parent-copilot').selectOption('keyboard');
  await page.getByTestId('parent-ok').click();
  await expect(page.getByTestId('copilot-hud')).toBeVisible();
  // Sauvegarde différée : on attend qu'elle soit écrite.
  await expect
    .poll(async () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('petit-train.save') ?? '{}').settings?.copilot,
      ),
    )
    .toBe('keyboard');
  // Le clavier est au copilote : Ctrl+P ouvre toujours l'invite, puis le menu parent.
  await openParentMenu(page);
  await page.getByTestId('parent-copilot').selectOption('off');
  await page.getByTestId('parent-ok').click();
  await expect(page.getByTestId('copilot-hud')).toBeHidden();
  expect(errors).toEqual([]);
});
