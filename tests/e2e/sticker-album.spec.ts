import { expect, test, type Page } from '@playwright/test';
import { STICKERS, stickersOf } from '../../src/stickers/catalog';
import { installFakePad, openParentMenu, PAD, state, tapPad, watchErrors } from './support';

/**
 * Album d'autocollants (addendum 0.3 §7, jalon D) : au dépôt, Menu l'ouvre ; ←/→ tournent les
 * pages ; B, Y ou Menu le referment ; le reste ne fait rien ; Y repart. Le parent le voit aussi
 * depuis son menu (« Album… »). `?stickers=` donne la vache et la gare pour la partie.
 */
const albumPage = async (page: Page) => (await state(page)).depotAlbum;
const OWNED = '?debug&seed=7&quality=0&timescale=4&stickers=cow,station';

async function title(page: Page, query: string): Promise<void> {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__tchou?.ready === true);
  expect((await state(page)).depotOpen).toBe(1);
}

test('au dépôt, à la manette : Menu ouvre, ←/→ tournent, B, Y ou Menu ferment, Y repart', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await installFakePad(page);
  await title(page, OWNED);
  const album = page.getByTestId('sticker-album');
  const slots = album.locator('.sticker-slot');
  await expect(album).toBeHidden();
  await expect(page.getByTestId('hud-album-key')).toBeVisible();

  // Menu : la page des animaux, la vache en couleur, les 12 autres en silhouette.
  await tapPad(page, PAD.MENU);
  await expect.poll(() => albumPage(page)).toBe(0);
  await expect(album).toBeVisible();
  await expect(slots).toHaveCount(13);
  await expect(album.locator('.sticker-slot.owned')).toHaveCount(1);
  await expect(album.locator('.sticker-slot.owned')).toHaveAttribute('data-sticker', 'cow');
  // Album ouvert, A et X ne font rien (on reste à l'étape loco, album ouvert).
  await tapPad(page, PAD.A);
  await tapPad(page, PAD.X);
  expect(await albumPage(page)).toBe(0);
  expect((await state(page)).depotStep).toBe(0);

  // → : les lieux (la gare), → : le ciel, → : les voyages, puis le juke-box (plus bas). Chaque page a sa couleur (bord de l'onglet actif), donnée par StickerAlbum
  // (addendum 0.4 : N pages).
  const activeTab = album.locator('.sticker-tab.active');
  await expect(activeTab).toHaveCSS('border-top-color', 'rgb(70, 167, 88)');
  await tapPad(page, PAD.DPAD_RIGHT);
  await expect.poll(() => albumPage(page)).toBe(1);
  await expect(slots).toHaveCount(9);
  await expect(album.locator('.sticker-slot.owned')).toHaveAttribute('data-sticker', 'station');
  await expect(activeTab).toHaveCSS('border-top-color', 'rgb(62, 142, 222)');
  await tapPad(page, PAD.DPAD_RIGHT);
  await expect.poll(() => albumPage(page)).toBe(2);
  await expect(slots).toHaveCount(10);
  await expect(activeTab).toHaveCSS('border-top-color', 'rgb(142, 78, 198)');
  await tapPad(page, PAD.DPAD_RIGHT);
  await expect.poll(() => albumPage(page)).toBe(3);
  // La page voyages grandit avec chaque biome rare (addendum 0.4).
  await expect(slots).toHaveCount(stickersOf('trips').length);
  await expect(activeTab).toHaveCSS('border-top-color', 'rgb(247, 107, 21)');
  // → : le juke-box (addendum 0.6 §5 quinquies), entré par sa colonne de gauche : ← en ressort
  // vers les voyages (sa grille : jukebox.spec.ts).
  await tapPad(page, PAD.DPAD_RIGHT);
  await expect.poll(() => albumPage(page)).toBe(4);
  await tapPad(page, PAD.DPAD_LEFT);
  await expect.poll(() => albumPage(page)).toBe(3);

  // B referme ; Menu rouvre puis referme ; rouvert, Y le referme ; puis Y repart.
  await tapPad(page, PAD.B);
  await expect.poll(() => albumPage(page)).toBe(-1);
  await expect(album).toBeHidden();
  await tapPad(page, PAD.MENU);
  await expect.poll(() => albumPage(page)).toBe(0);
  await tapPad(page, PAD.MENU);
  await expect.poll(() => albumPage(page)).toBe(-1);
  await tapPad(page, PAD.MENU);
  await tapPad(page, PAD.Y);
  await expect.poll(() => albumPage(page)).toBe(-1);
  expect((await state(page)).depotOpen).toBe(1);
  await tapPad(page, PAD.Y);
  await expect.poll(async () => (await state(page)).depotOpen, { timeout: 30_000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('menu parent : « Album… » montre le même album, en lecture', async ({ page }) => {
  const errors = watchErrors(page);
  await title(page, OWNED);
  await openParentMenu(page);
  await page.getByTestId('parent-album').click();
  const panel = page.getByTestId('parent-sticker-album');
  await expect(panel).toBeVisible();
  await expect(page.getByTestId('sticker-count')).toContainText(
    `2 autocollants sur ${STICKERS.length}`,
  );
  await expect(panel.locator('.sticker-slot')).toHaveCount(13);
  // L'onglet des lieux : la gare en couleur.
  await panel.locator('.sticker-tab[data-page="places"]').click();
  await expect(panel.locator('.sticker-slot')).toHaveCount(9);
  await expect(panel.locator('.sticker-slot.owned')).toHaveAttribute('data-sticker', 'station');
  // Échap ferme le panneau ; le menu reste ouvert, son bouton choisi.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(page.getByTestId('parent-menu')).toBeVisible();
  await expect(page.getByTestId('parent-album')).toBeFocused();
  expect(errors).toEqual([]);
});
