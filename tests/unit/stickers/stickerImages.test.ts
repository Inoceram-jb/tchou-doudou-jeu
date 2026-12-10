import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { STICKERS } from '../../../src/stickers/catalog';

describe('images des autocollants (`npm run stickers`)', () => {
  it('chaque autocollant du catalogue a son image dans public/stickers/', () => {
    const missing = STICKERS.filter((id) => !existsSync(`public/stickers/${id}.webp`));
    expect(missing).toEqual([]);
  });
});
