/** Pool d'objets réutilisables : on recycle au lieu de détruire puis recréer (GDD §5.3). */
export class Pool<T extends object> {
  private readonly free: T[] = [];
  private readonly active = new Set<T>();

  constructor(
    private readonly create: () => T,
    private readonly reset?: (item: T) => void,
  ) {}

  acquire(): T {
    const item = this.free.pop() ?? this.create();
    this.active.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.active.delete(item)) return;
    this.reset?.(item);
    this.free.push(item);
  }

  prewarm(count: number): void {
    for (let i = 0; i < count; i++) this.free.push(this.create());
  }

  get activeCount(): number {
    return this.active.size;
  }

  get freeCount(): number {
    return this.free.length;
  }
}
