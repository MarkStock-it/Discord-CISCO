import { describe, expect, it } from 'vitest';
import { CooldownStore } from '../src/interactions/cooldowns';

describe('cooldowns', () => {
  it('allows the first request and reports exact remaining time', () => {
    const store = new CooldownStore();
    expect(store.consume('guild:user:command', 10, 1_000)).toBe(0);
    expect(store.consume('guild:user:command', 10, 4_000)).toBe(7_000);
    expect(store.consume('guild:user:command', 10, 11_000)).toBe(0);
  });

  it('isolates independent cooldown keys', () => {
    const store = new CooldownStore();
    store.consume('one', 10, 0);
    expect(store.consume('two', 10, 1)).toBe(0);
  });
});
