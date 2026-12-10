import { describe, expect, it } from 'vitest';
import { StationAutodrive } from '../../../src/debug/autodrive';

describe('?autodrive=station : rouler, s’arrêter à chaque gare, repartir après la visite', () => {
  it('roule au cran 3 tant qu’aucune gare n’est atteinte', () => {
    const drive = new StationAutodrive();
    expect(drive.notch(100, -1, 0)).toBe(3);
    expect(drive.notch(100, 400, 0)).toBe(3);
  });

  it('au quai, il coupe et attend que la visite soit comptée, puis repart sans y revenir', () => {
    const drive = new StationAutodrive();
    expect(drive.notch(401, 400, 0)).toBe(3);
    expect(drive.notch(402, 400, 0)).toBe(0);
    // Le train se range, les passagers montent : on attend.
    expect(drive.notch(398, 400, 0)).toBe(0);
    expect(drive.notch(405, 400, 0)).toBe(0);
    // « En voiture ! » : la gare est comptée, on repart, même devant ce quai.
    expect(drive.notch(405, 400, 1)).toBe(3);
    expect(drive.notch(430, 400, 1)).toBe(3);
  });

  it('s’arrête aussi à la gare suivante', () => {
    const drive = new StationAutodrive();
    drive.notch(402, 400, 0);
    drive.notch(405, 400, 1);
    expect(drive.notch(900, 899, 1)).toBe(3);
    expect(drive.notch(902, 899, 1)).toBe(0);
  });
});
