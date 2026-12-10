import { describe, expect, it } from 'vitest';
import { driverAway, InputMode, isTouchScreen } from '../../../src/input/InputMode';

describe('InputMode (addendum 0.8 §1) : tactile ou classique', () => {
  it('auto : tactile au départ sur un écran tactile sans survol, classique ailleurs', () => {
    expect(new InputMode('auto', true).current).toBe('touch');
    expect(new InputMode('auto', false).current).toBe('classic');
  });

  it('auto : la dernière entrée gagne', () => {
    const mode = new InputMode('auto', true);
    mode.note('classic');
    expect(mode.current).toBe('classic');
    mode.note('touch');
    expect(mode.current).toBe('touch');
  });

  it('imposé par le parent : les entrées ne le changent pas', () => {
    const touch = new InputMode('touch', false);
    touch.note('classic');
    expect(touch.current).toBe('touch');
    const classic = new InputMode('classic', true);
    classic.note('touch');
    expect(classic.current).toBe('classic');
  });

  it('retour en auto : la dernière entrée, même notée pendant le réglage imposé', () => {
    const mode = new InputMode('classic', false);
    mode.note('touch');
    mode.set('auto');
    expect(mode.current).toBe('touch');
  });
});

describe('isTouchScreen : pointeur grossier et pas de survol', () => {
  const media = (matching: string[]) => (query: string) => ({ matches: matching.includes(query) });
  it('tablette et téléphone : oui ; PC, même à écran tactile : non', () => {
    expect(isTouchScreen(media(['(pointer: coarse) and (hover: none)']))).toBe(true);
    expect(isTouchScreen(media([]))).toBe(false);
  });
});

describe('driverAway : le train ralentit jusqu’à l’arrêt', () => {
  it('classique : la manette de J1 est perdue ; le portrait ne compte pas', () => {
    expect(driverAway('classic', { padLost: true, portrait: false })).toBe(true);
    expect(driverAway('classic', { padLost: false, portrait: true })).toBe(false);
  });

  it('tactile : l’appareil est en portrait ; une manette perdue ne compte plus', () => {
    expect(driverAway('touch', { padLost: false, portrait: true })).toBe(true);
    expect(driverAway('touch', { padLost: true, portrait: false })).toBe(false);
  });
});
