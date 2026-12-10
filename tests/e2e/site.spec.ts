import { expect, test, type Page } from '@playwright/test';
import { RECORDED_NAME } from '../../src/save/constants';
import { SOURCE_URL, SUPPORT_URL } from '../../src/site/support';
import { watchErrors } from './support';

/**
 * Page d'accueil (addendum 0.5 jalon A) : la page et le jeu dans le même document ; « Jouer »
 * charge le jeu, masque la page, demande le plein écran ; le clic vaut activation : le son
 * démarre. `?jouer` (ou un paramètre du jeu) démarre le jeu sans la page.
 */
const ready = (page: Page) => page.waitForFunction(() => window.__tchou?.ready === true);
const savedName = (page: Page) =>
  page.evaluate(
    () =>
      (
        JSON.parse(localStorage.getItem('petit-train.save') ?? '{}') as {
          settings?: { playerName?: string };
        }
      ).settings?.playerName ?? null,
  );

test('la page, puis Jouer : le jeu tourne, en plein écran, avec le son', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page).toHaveTitle('Tchou-Doudou');
  const site = page.getByTestId('site');
  await expect(site).toBeVisible();
  await expect(page.getByTestId('site-version')).toHaveText(/^version \d+\.\d+/);
  // Addendum 0.8.1 §1 : « de 4 à 104 ans », et la carte « À partir de 4 ans ».
  await expect(page.locator('.site-tagline')).toHaveText(
    'Un petit train à conduire, pour les enfants de 4 à 104 ans.',
  );
  await expect(page.getByTestId('site-idea').locator('h3').first()).toHaveText('À partir de 4 ans');
  await expect(page.getByTestId('site-touch')).toBeHidden(); // conseils pour le doigt
  await expect(page.locator('.site-advice')).toBeVisible();
  // Addendum 0.9 §3.3 : le jeu démarre sans prénom ; un conseil au parent, sous le champ.
  await expect(page.getByTestId('site-name-tip')).toContainText('menu parent');
  expect(await page.evaluate(() => window.__tchou)).toBeUndefined();

  await page.getByTestId('site-play').click();
  await ready(page);
  await expect(site).toBeHidden();
  expect(await page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__tchou!.audio())).toBe('running');
  expect(errors).toEqual([]);
});

test('le prénom saisi est enregistré, et pré-remplit le champ ensuite', async ({ page }) => {
  await page.goto('/');
  const field = page.getByTestId('site-name');
  await expect(field).toHaveValue('');
  await field.fill('  Léa ');
  await page.getByTestId('site-play').click();
  await ready(page);
  await expect.poll(() => savedName(page)).toBe('Léa'); // écriture différée (SaveStore)
  expect((await page.evaluate(() => window.__tchou!.album())).name.join('')).toBe('LEA');

  await page.goto('/');
  await expect(page.getByTestId('site-name')).toHaveValue('Léa');
  await page.getByTestId('site-name').fill('');
  await page.getByTestId('site-play').click();
  await ready(page);
  expect(await savedName(page)).toBe('Léa');
});

test('?jouer démarre le jeu sans la page', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/?jouer');
  await ready(page);
  await expect(page.getByTestId('site')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('la page présente le jeu, les commandes et les crédits, sans aucun prénom', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByTestId('site-hero')).toBeVisible();
  await expect(page.getByTestId('site-idea').locator('li')).toHaveCount(4);
  const controls = page.getByTestId('site-controls');
  await expect(controls).toContainText('Siffler');
  await expect(controls).toContainText('Ctrl');
  await expect(controls).toContainText('3 secondes');
  // Sur ordinateur : manette et clavier ; la colonne « au doigt » est cachée (addendum 0.8 D).
  await expect(controls.getByText('Ctrl')).toBeVisible();
  await expect(controls.getByText('levier').first()).toBeHidden();
  const credits = page.getByTestId('site-credits');
  await expect(credits).not.toHaveAttribute('open'); // repliés au départ
  await credits.locator('summary').click();
  await expect(credits).toContainText('Lyria');
  const text = await page.getByTestId('site').innerText();
  // Addendum 0.5 §1 : aucun prénom sur la page (pas même celui des clips).
  expect(text.toLowerCase()).not.toContain(RECORDED_NAME.toLowerCase());
});

test('dons (addendum 0.9.1) : en bas de la page seulement, jamais dans le jeu', async ({
  page,
}) => {
  await page.goto('/');
  const support = page.getByTestId('site-support');
  if (SUPPORT_URL === '') {
    await expect(support).toHaveCount(0); // adresse pas encore donnée : rien d'affiché
  } else {
    const link = support.getByRole('link', { name: /Soutenir/ });
    await expect(link).toHaveAttribute('href', SUPPORT_URL);
    await expect(link).toHaveAttribute('target', '_blank');
    // Sous les crédits, au-dessus du pied de page.
    const y = async (id: string) => (await page.locator(id).boundingBox())?.y ?? Number.NaN;
    expect(await y('[data-testid="site-support"]')).toBeGreaterThan(
      await y('[data-testid="site-credits"]'),
    );
    expect(await y('.site-footer')).toBeGreaterThan(await y('[data-testid="site-support"]'));
  }
  await page.goto('/?jouer');
  await ready(page);
  await expect(page.locator('a[href*="ko-fi"]')).toHaveCount(0);
});

test('code source (1.0.1) : lien dans le pied de page, jamais dans le jeu', async ({ page }) => {
  for (const [lang, name] of [
    ['fr', 'Code source sur GitHub'],
    ['en', 'Source code on GitHub'],
  ]) {
    await page.goto(`/?lang=${lang}`);
    const link = page.locator('.site-footer').getByRole('link', { name });
    await expect(link).toHaveAttribute('href', SOURCE_URL);
    await expect(link).toHaveAttribute('target', '_blank');
  }
  await page.goto('/?jouer');
  await ready(page);
  await expect(page.locator('a[href*="github"]')).toHaveCount(0);
});

/** Addendum 1.0 A : la page en français ou en anglais. */
const PLAY = { fr: 'Jouer', en: 'Play' } as const;
const savedLang = (page: Page) =>
  page.evaluate(
    () =>
      (
        JSON.parse(localStorage.getItem('petit-train.save') ?? '{}') as {
          settings?: { locale?: string };
        }
      ).settings?.locale ?? null,
  );
async function expectLocale(page: Page, locale: 'fr' | 'en'): Promise<void> {
  await expect(page.getByTestId('site-play')).toContainText(PLAY[locale]);
  await expect(page.locator('html')).toHaveAttribute('lang', locale);
  const buttons = page.getByTestId('site-lang');
  for (const l of ['fr', 'en']) {
    await expect(buttons.locator(`[data-locale="${l}"]`)).toHaveAttribute(
      'aria-pressed',
      String(l === locale),
    );
  }
}

test('langue : le sélecteur change la page, garde le prénom et le ciel, et le choix reste', async ({
  page,
}) => {
  await page.goto('/');
  await expectLocale(page, 'fr');
  expect(await savedLang(page)).toBeNull(); // rien d'écrit sans choix
  await page.getByTestId('site-name').fill('Léa');
  const sky = await page.getByTestId('site').getAttribute('data-sky');
  await page.getByTestId('site-sky').click();

  await page.getByRole('button', { name: 'English' }).click();
  await expectLocale(page, 'en');
  await expect(page.getByTestId('site-name')).toHaveValue('Léa');
  expect(await page.getByTestId('site').getAttribute('data-sky')).not.toBe(sky);
  await expect(page.getByRole('button', { name: 'English' })).toBeFocused();

  await page.reload();
  await expectLocale(page, 'en');

  // Le jeu garde la langue en enregistrant la partie.
  await page.getByTestId('site-name').fill('Léa');
  await page.getByTestId('site-play').click();
  await ready(page);
  await expect.poll(() => savedName(page)).toBe('Léa');
  expect(await savedLang(page)).toBe('en');
});

test('?lang l’emporte sans rien enregistrer ; le sélecteur l’ôte de l’adresse', async ({
  page,
}) => {
  await page.goto('/?lang=en');
  await expectLocale(page, 'en');
  expect(await savedLang(page)).toBeNull();
  await page.getByRole('button', { name: 'Français' }).click();
  await expectLocale(page, 'fr');
  expect(new URL(page.url()).search).toBe('');
  await page.reload();
  await expectLocale(page, 'fr');
});

test.describe('navigateur en anglais', () => {
  test.use({ locale: 'en-US' });
  test('la page est en anglais, sans texte français', async ({ page }) => {
    await page.goto('/');
    await expectLocale(page, 'en');
    await page.getByTestId('site-credits').locator('summary').click();
    // `textContent` : les conseils pour le doigt aussi, cachés sur ordinateur.
    const text = (await page.getByTestId('site').textContent()) ?? '';
    const labels = await page
      .getByTestId('site')
      .locator('[aria-label]:not([data-locale]):not(.site-lang), img[alt]')
      .evaluateAll((els) =>
        els.map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('alt') ?? ''}`),
      );
    expect(`${text} ${labels.join(' ')}`).not.toMatch(
      /[àâéèêëîïôùûç«»]|\b(?:le|la|les|des|une|dans|pour|avec|Jouer|Menu parent)\b/,
    );
    expect(text.toLowerCase()).not.toContain(RECORDED_NAME.toLowerCase());
  });
});

test.describe('jour et nuit', () => {
  const at = (hour: number) => new Date(2026, 10, 26, hour, 0);
  const sky = (page: Page) => page.getByTestId('site').getAttribute('data-sky');

  test('de jour à 10 h ; le soleil fait venir la nuit, la lune ramène le jour', async ({
    page,
  }) => {
    await page.clock.setFixedTime(at(10));
    await page.goto('/');
    expect(await sky(page)).toBe('day');
    const toggle = page.getByTestId('site-sky');
    await expect(toggle).toHaveAttribute('aria-label', 'Passer à la nuit');
    await toggle.click();
    expect(await sky(page)).toBe('night');
    await expect(toggle).toHaveAttribute('aria-label', 'Passer au jour');
    await toggle.click();
    expect(await sky(page)).toBe('day');
  });

  test('de nuit à 22 h', async ({ page }) => {
    await page.clock.setFixedTime(at(22));
    await page.goto('/');
    expect(await sky(page)).toBe('night');
  });

  test('mouvement réduit : la bascule se fait sans animation et le héros est immobile', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const durations = await page
      .getByTestId('site-sky')
      .locator('svg')
      .evaluateAll((svgs) => svgs.map((s) => getComputedStyle(s).transitionDuration));
    expect(durations.length).toBe(2);
    for (const d of durations) expect(d).toMatch(/^0s(, 0s)*$/);
    const anims = await page
      .getByTestId('site-hero')
      .locator('.site-hero-train, .site-hero-prop')
      .evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
    expect(anims.length).toBe(13);
    for (const a of anims) expect(a).toBe('none');
  });

  test('image principale : tous les calques chargent, le train et des objets débordent du cadre, phare la nuit', async ({
    page,
  }) => {
    await page.clock.setFixedTime(at(10));
    await page.goto('/');
    const hero = page.getByTestId('site-hero');
    const imgs = hero.locator('img');
    await expect(imgs).toHaveCount(15);
    await expect
      .poll(() =>
        imgs.evaluateAll((list) =>
          list.every(
            (im) => (im as HTMLImageElement).complete && (im as HTMLImageElement).naturalWidth > 0,
          ),
        ),
      )
      .toBe(true);

    const frame = (await page.getByTestId('site-hero-frame').boundingBox())!;
    const train = (await page.getByTestId('site-hero-train').boundingBox())!;
    // Le train déborde sous le cadre blanc, vers le spectateur (C2).
    expect(train.y + train.height).toBeGreaterThan(frame.y + frame.height + 8);

    // Plusieurs objets chamboulés dépassent hors du cadre blanc (C2).
    const props = hero.locator('.site-hero-prop');
    const propCount = await props.count();
    expect(propCount).toBe(12);
    let outside = 0;
    for (let i = 0; i < propCount; i++) {
      const box = (await props.nth(i).boundingBox())!;
      if (
        box.x < frame.x ||
        box.y < frame.y ||
        box.x + box.width > frame.x + frame.width ||
        box.y + box.height > frame.y + frame.height
      ) {
        outside++;
      }
    }
    expect(outside).toBeGreaterThanOrEqual(4);

    // Même en grande résolution bureau (1920×1080), le train ne passe jamais sous le libellé Prénom.
    await page.setViewportSize({ width: 1920, height: 1080 });
    const trainBig = (await page.getByTestId('site-hero-train').boundingBox())!;
    const nameLabel = (await page.locator('.site-name span').boundingBox())!;
    expect(trainBig.y + trainBig.height).toBeLessThan(nameLabel.y);

    // De nuit, le phare du train s'allume (C3).
    const headlight = hero.locator('.site-hero-headlight');
    expect(Number(await headlight.evaluate((el) => getComputedStyle(el).opacity))).toBe(0);
    await page.getByTestId('site-sky').click();
    await expect
      .poll(async () => Number(await headlight.evaluate((el) => getComputedStyle(el).opacity)))
      .toBeGreaterThan(0.5);
  });
});

/** Addendum 0.8 D : au doigt, des conseils au parent remplacent l'avertissement « ordinateur ». */
async function expectTouchPage(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText('À jouer sur ordinateur')).toHaveCount(0);
  await expect(page.locator('.site-advice')).toBeHidden(); // le conseil pour ordinateur
  await expect(page.getByTestId('site-name-tip')).toBeVisible(); // celui du prénom reste
  await expect(page.getByTestId('site-play')).toBeVisible();
  const tips = page.getByTestId('site-touch');
  await expect(tips).toBeVisible();
  for (const tip of ['écran d’accueil', 'Accès guidé', 'Épinglage d’application', 'silencieux']) {
    await expect(tips).toContainText(tip);
  }
  // Les commandes : au doigt et à la manette ; le clavier est caché.
  const controls = page.getByTestId('site-controls');
  await expect(controls.getByText('levier').first()).toBeVisible();
  await expect(controls.getByText('coin en haut à gauche')).toBeVisible();
  await expect(controls.getByText('Ctrl')).toBeHidden();
  await expectNoOverflow(page);
  // En anglais aussi (addendum 1.0).
  await page.getByRole('button', { name: 'English' }).tap();
  await expect(controls.getByText('top left corner')).toBeVisible();
  await expectNoOverflow(page);
}

async function expectNoOverflow(page: Page): Promise<void> {
  const overflowX = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflowX).toBeLessThanOrEqual(0);
  // Aucune case du tableau ne déborde (la page défile dans `.site`, qui cache le débordement).
  const overflowing = await page.locator('.site-board td').evaluateAll((cells) => {
    const board = document.querySelector('.site-board')!.getBoundingClientRect();
    return cells
      .filter((c) => c.getClientRects().length > 0)
      .filter(
        (c) =>
          c.getBoundingClientRect().right > board.right + 1 || c.scrollWidth > c.clientWidth + 1,
      )
      .map((c) => c.textContent?.trim());
  });
  expect(overflowing).toEqual([]);
}

test.describe('sur téléphone, en portrait (la page se lit souvent ainsi)', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });
  test('conseils au parent, commandes au doigt, rien ne déborde', ({ page }) =>
    expectTouchPage(page));
});

test.describe('sur tablette, en paysage', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 1180, height: 820 } });
  test('conseils au parent, commandes au doigt, rien ne déborde', ({ page }) =>
    expectTouchPage(page));
});
