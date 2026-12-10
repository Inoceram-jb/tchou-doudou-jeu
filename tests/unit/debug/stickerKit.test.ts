import { Box3, MeshStandardMaterial } from 'three';
import { describe, expect, it } from 'vitest';
import { Kit } from '../../../src/debug/stickerKit';
import type { DecorKind } from '../../../src/models/decor';

describe('Le studio des autocollants', () => {
  // 0.7 D5 : la grange et les immeubles montraient leur soubassement (4 m sous terre) sous le
  // socle de 0,5 m du diorama.
  it('le soubassement d’un bâtiment reste dans l’épaisseur du socle', () => {
    const kit = new Kit(new MeshStandardMaterial());
    for (const kind of ['barn', 'building', 'tallBuilding', 'chalet', 'tent'] as DecorKind[]) {
      for (const scale of [1, 0.8]) {
        const mesh = kit.decor(kind, [0, 0, 0], 0, scale);
        const box = new Box3().setFromObject(mesh);
        expect(box.min.y, `${kind} × ${scale}`).toBeGreaterThanOrEqual(-0.3 - 1e-6);
        expect(box.max.y, kind).toBeGreaterThan(1);
      }
    }
  });
});
