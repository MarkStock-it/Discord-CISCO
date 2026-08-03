export class CooldownStore {
  private readonly expirations = new Map<string, number>();

  consume(key: string, durationSeconds: number, now = Date.now()): number {
    const expiration = this.expirations.get(key) ?? 0;
    if (expiration > now) return expiration - now;
    this.expirations.set(key, now + durationSeconds * 1_000);
    this.prune(now);
    return 0;
  }

  private prune(now: number): void {
    if (this.expirations.size < 1_000) return;
    for (const [key, expiration] of this.expirations) {
      if (expiration <= now) this.expirations.delete(key);
    }
  }
}
