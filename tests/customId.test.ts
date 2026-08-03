import { describe, expect, it } from 'vitest';
import { buildCustomId, parseCustomId } from '../src/interactions/customId';

describe('custom ID parsing', () => {
  it('round trips a valid namespaced ID', () => {
    const value = buildCustomId('announcement', 'approve', 42);
    expect(value).toBe('announcement:approve:42');
    expect(parseCustomId(value)).toEqual({
      namespace: 'announcement',
      action: 'approve',
      entityId: 42,
    });
  });

  it('supports existing deployed component IDs', () => {
    expect(parseCustomId('challenge_submit_7')).toEqual({
      namespace: 'challenge',
      action: 'submit',
      entityId: 7,
    });
    expect(parseCustomId('approval:reject:9')?.action).toBe('reject');
  });

  it.each([
    'announcement:delete:1',
    'announcement:approve:-1',
    'announcement:approve:1.5',
    'announcement:approve:0',
    'unknown:ask:1',
    'announcement:ask:1:extra',
  ])('rejects malformed or unsupported IDs: %s', (value) => {
    expect(parseCustomId(value)).toBeNull();
  });
});
