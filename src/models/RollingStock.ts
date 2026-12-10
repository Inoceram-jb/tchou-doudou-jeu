import type { BaseColor } from './palette';
import { createLocomotive, createWagon, type VehicleModel } from './vehicles';
import type { LocoId, TrainConfig, WagonKind } from '../train/catalog';

/**
 * Cache des modèles de véhicules : chaque loco et chaque wagon × couleur n'est construit
 * qu'une fois, puis partagé (dépôt, monde, wagons identiques d'un même train). Le cache
 * possède les géométries : les vues ne les libèrent pas.
 */
export class RollingStock {
  private readonly cache = new Map<string, VehicleModel>();

  get size(): number {
    return this.cache.size;
  }

  loco(id: LocoId): VehicleModel {
    return this.get(`loco:${id}`, () => createLocomotive(id));
  }

  wagon(kind: WagonKind, color: BaseColor): VehicleModel {
    return this.get(`wagon:${kind}:${color}`, () => createWagon(kind, color));
  }

  /** Modèles d'un train, loco en tête. */
  models(config: TrainConfig): VehicleModel[] {
    return [this.loco(config.loco), ...config.wagons.map((w) => this.wagon(w.kind, w.color))];
  }

  dispose(): void {
    for (const m of this.cache.values()) m.geometry.dispose();
    this.cache.clear();
  }

  private get(key: string, build: () => VehicleModel): VehicleModel {
    let model = this.cache.get(key);
    if (!model) {
      model = build();
      this.cache.set(key, model);
    }
    return model;
  }
}
