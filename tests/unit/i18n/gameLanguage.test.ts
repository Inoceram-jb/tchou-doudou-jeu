import { describe, expect, it, vi } from 'vitest';
import { GAME_TEXT } from '../../../src/i18n/game';
import { GameLanguage } from '../../../src/i18n/game/GameLanguage';
import type { Locale } from '../../../src/i18n/locale';

describe('GameLanguage — la langue change au dépôt (addendum 1.0 §3)', () => {
  it('langue du lancement, donnée tout de suite à qui la suit', () => {
    const language = new GameLanguage(() => 'en');
    const apply = vi.fn();
    language.follow(apply);
    expect(language.locale).toBe('en');
    expect(apply.mock.calls).toEqual([[GAME_TEXT.en, 'en']]);
  });

  it('un nouveau choix attend le dépôt, puis s’applique une seule fois', () => {
    let wanted: Locale = 'fr';
    const language = new GameLanguage(() => wanted);
    const apply = vi.fn();
    language.follow(apply);
    wanted = 'en';
    language.update(false);
    expect(language.text).toBe(GAME_TEXT.fr);
    language.update(true);
    language.update(true);
    expect(language.text).toBe(GAME_TEXT.en);
    expect(apply.mock.calls).toEqual([
      [GAME_TEXT.fr, 'fr'],
      [GAME_TEXT.en, 'en'],
    ]);
  });
});
