import { describe, expect, it } from 'vitest';
import {
  PHOTO_MAX_SIDE,
  photoFileName,
  photoFrame,
  type Point,
} from '../../../src/photo/photoFrame';

/** Aire d'un polygone (formule du lacet). */
const area = (points: readonly Point[]): number => {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!;
    const b = points[(i + 1) % points.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
};

const NOV_12 = '12 novembre 2026';

describe('photoFrame — cadre en bois de la photo-souvenir (addendum 0.2 §8)', () => {
  it('la photo garde sa taille et le cadre l’entoure d’une même épaisseur', () => {
    const f = photoFrame(1280, 720, NOV_12);
    expect(f.photo).toEqual({ x: f.border, y: f.border, w: 1280, h: 720 });
    expect(f.width).toBe(1280 + 2 * f.border);
    expect(f.height).toBe(720 + 2 * f.border);
  });

  it(`une grande image est réduite (${PHOTO_MAX_SIDE} px au plus), proportions gardées`, () => {
    const f = photoFrame(3200, 1800, NOV_12);
    expect(f.photo.w).toBe(PHOTO_MAX_SIDE);
    expect(f.photo.h).toBe(900);
    const portrait = photoFrame(1000, 2000, NOV_12);
    expect(portrait.photo.h).toBe(PHOTO_MAX_SIDE);
    expect(portrait.photo.w).toBe(800);
  });

  it('épaisseur : environ 8 % du petit côté, jamais moins de 24 px', () => {
    expect(photoFrame(1280, 720, NOV_12).border).toBe(58);
    expect(photoFrame(320, 180, NOV_12).border).toBe(24);
  });

  it('les quatre planches couvrent exactement le cadre, sans déborder', () => {
    const f = photoFrame(1280, 720, NOV_12);
    expect(f.planks.map((p) => p.side).sort()).toEqual(['bottom', 'left', 'right', 'top']);
    const total = f.planks.reduce((s, p) => s + area(p.points), 0);
    expect(total).toBeCloseTo(f.width * f.height - f.photo.w * f.photo.h, 6);
    for (const p of f.planks) {
      for (const { x, y } of p.points) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(f.width);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(y).toBeLessThanOrEqual(f.height);
      }
    }
    // Lumière d'en haut : la planche du haut est la plus claire, celle du bas la plus sombre.
    const color = (side: string) => f.planks.find((p) => p.side === side)!.color;
    expect(new Set(f.planks.map((p) => p.color)).size).toBeGreaterThan(1);
    expect(color('left')).toBe(color('right'));
  });

  it('le fil du bois suit chaque planche, à l’intérieur du cadre', () => {
    const f = photoFrame(1280, 720, NOV_12);
    const b = f.border;
    expect(f.grain.length).toBeGreaterThanOrEqual(8);
    for (const { from, to } of f.grain) {
      // Horizontale dans le haut ou le bas, verticale dans les côtés.
      const horizontal = from.y === to.y;
      expect(horizontal || from.x === to.x).toBe(true);
      if (horizontal) {
        const inTop = from.y > 0 && from.y < b;
        const inBottom = from.y > f.height - b && from.y < f.height;
        expect(inTop || inBottom).toBe(true);
      } else {
        const inLeft = from.x > 0 && from.x < b;
        const inRight = from.x > f.width - b && from.x < f.width;
        expect(inLeft || inRight).toBe(true);
      }
    }
  });

  it('une cheville de bois dans chaque coin', () => {
    const f = photoFrame(1280, 720, NOV_12);
    const b = f.border;
    expect(f.pegs).toHaveLength(4);
    const corners = f.pegs.map((p) => `${p.x < b ? 'L' : 'R'}${p.y < b ? 'T' : 'B'}`).sort();
    expect(corners).toEqual(['LB', 'LT', 'RB', 'RT']);
    for (const p of f.pegs) {
      expect(p.x > b && p.x < f.width - b).toBe(false);
      expect(p.r).toBeGreaterThan(0);
      expect(p.r).toBeLessThan(b / 2);
    }
  });

  it('la date, en petit, sur la planche du bas, calée à droite avant le coin', () => {
    const f = photoFrame(1280, 720, NOV_12);
    const b = f.border;
    expect(f.date.text).toBe('12 novembre 2026');
    expect(f.date.y).toBeGreaterThan(f.height - b);
    expect(f.date.y).toBeLessThan(f.height);
    expect(f.date.x).toBeLessThanOrEqual(f.width - b);
    expect(f.date.x).toBeGreaterThan(f.width / 2);
    expect(f.date.size).toBeLessThan(b * 0.6);
    expect(f.date.size).toBeGreaterThan(b * 0.25);
  });
});

// La date et la légende sont dans le catalogue de chaque langue (`i18n/gameText.test.ts`).
describe('photoFileName', () => {
  it('un nom de fichier daté, à la seconde, sans espace ni accent', () => {
    expect(photoFileName(new Date(2026, 10, 12, 15, 30, 7))).toBe(
      'tchou-doudou-2026-11-12-153007.jpg',
    );
    expect(photoFileName(new Date(2027, 0, 1, 8, 5, 0))).toBe('tchou-doudou-2027-01-01-080500.jpg');
  });
});
