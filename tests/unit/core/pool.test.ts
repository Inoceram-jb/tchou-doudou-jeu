import { describe, expect, it } from 'vitest';
import { Pool } from '../../../src/core/Pool';

describe('Pool', () => {
  it('réutilise les objets relâchés au lieu d’en créer de nouveaux', () => {
    let created = 0;
    const pool = new Pool(
      () => ({ id: ++created, value: 0 }),
      (o) => {
        o.value = 0;
      },
    );
    const a = pool.acquire();
    a.value = 5;
    pool.release(a);
    const b = pool.acquire();
    expect(b).toBe(a);
    expect(b.value).toBe(0);
    expect(created).toBe(1);
  });

  it('compte les objets actifs et libres', () => {
    const pool = new Pool(() => ({}));
    const a = pool.acquire();
    pool.acquire();
    expect(pool.activeCount).toBe(2);
    pool.release(a);
    expect(pool.activeCount).toBe(1);
    expect(pool.freeCount).toBe(1);
  });

  it('ignore un double relâchement', () => {
    const pool = new Pool(() => ({}));
    const a = pool.acquire();
    pool.release(a);
    pool.release(a);
    expect(pool.freeCount).toBe(1);
    expect(pool.activeCount).toBe(0);
  });

  it('peut être préchauffé', () => {
    let created = 0;
    const pool = new Pool(() => ({ n: ++created }));
    pool.prewarm(4);
    expect(pool.freeCount).toBe(4);
    pool.acquire();
    expect(created).toBe(4);
  });
});
