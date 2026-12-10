import { describe, expect, it } from 'vitest';
import { RollingStock } from '../../../src/models/RollingStock';

describe('RollingStock — modèles partagés par le dépôt et le monde', () => {
  it('construit chaque loco et chaque wagon×couleur une seule fois', () => {
    const stock = new RollingStock();
    expect(stock.loco('tram')).toBe(stock.loco('tram'));
    expect(stock.wagon('cars', 'sun')).toBe(stock.wagon('cars', 'sun'));
    expect(stock.wagon('cars', 'sun')).not.toBe(stock.wagon('cars', 'sky'));
    expect(stock.size).toBe(3);
  });

  it('donne les modèles d’un train : la loco puis les wagons dans l’ordre', () => {
    const stock = new RollingStock();
    const models = stock.models({
      loco: 'mountain',
      wagons: [
        { kind: 'cattle', color: 'tomato' },
        { kind: 'cattle', color: 'tomato' },
        { kind: 'caboose', color: 'violet' },
      ],
    });
    expect(models).toHaveLength(4);
    expect(models[0]).toBe(stock.loco('mountain'));
    expect(models[1]).toBe(models[2]);
    expect(models[3]).toBe(stock.wagon('caboose', 'violet'));
  });

  it('libère toutes ses géométries', () => {
    const stock = new RollingStock();
    const g = stock.loco('steam').geometry;
    let disposed = false;
    g.addEventListener('dispose', () => (disposed = true));
    stock.dispose();
    expect(disposed).toBe(true);
    expect(stock.size).toBe(0);
  });
});
