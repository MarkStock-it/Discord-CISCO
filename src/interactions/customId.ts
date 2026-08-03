import { UserInputError } from '../lib/errors';

export type CustomIdNamespace = 'announcement' | 'challenge';

export interface ParsedCustomId {
  namespace: CustomIdNamespace;
  action: string;
  entityId: number;
}

const ACTIONS: Record<CustomIdNamespace, ReadonlySet<string>> = {
  announcement: new Set(['ask', 'feedback', 'approve', 'reject', 'edit']),
  challenge: new Set(['submit', 'answer']),
};

export function buildCustomId(
  namespace: CustomIdNamespace,
  action: string,
  entityId: number,
): string {
  if (!ACTIONS[namespace].has(action) || !Number.isSafeInteger(entityId) || entityId <= 0) {
    throw new UserInputError('Invalid interaction identifier.');
  }
  const customId = `${namespace}:${action}:${entityId}`;
  if (customId.length > 100) {
    throw new UserInputError('Interaction identifier is too long.');
  }
  return customId;
}

export function parseCustomId(value: string): ParsedCustomId | null {
  if (value.length > 100) return null;
  const parts = value.split(':');
  if (parts.length !== 3) return parseLegacyCustomId(value);
  const [namespaceValue, action, idValue] = parts;
  if (!(namespaceValue in ACTIONS)) return parseLegacyCustomId(value);
  const namespace = namespaceValue as CustomIdNamespace;
  if (!ACTIONS[namespace].has(action) || !/^[1-9]\d*$/.test(idValue)) return null;
  const entityId = Number(idValue);
  if (!Number.isSafeInteger(entityId)) return null;
  return { namespace, action, entityId };
}

function parseLegacyCustomId(value: string): ParsedCustomId | null {
  const patterns: Array<{
    expression: RegExp;
    namespace: CustomIdNamespace;
    action: string;
  }> = [
    { expression: /^ask:(\d+)$/, namespace: 'announcement', action: 'ask' },
    { expression: /^feedback:(\d+)$/, namespace: 'announcement', action: 'feedback' },
    {
      expression: /^approval:(approve|reject):(\d+)$/,
      namespace: 'announcement',
      action: 'approval',
    },
    { expression: /^edit-modal:(\d+)$/, namespace: 'announcement', action: 'edit' },
    { expression: /^challenge_submit_(\d+)$/, namespace: 'challenge', action: 'submit' },
    { expression: /^challenge_answer_(\d+)$/, namespace: 'challenge', action: 'answer' },
  ];

  for (const pattern of patterns) {
    const match = pattern.expression.exec(value);
    if (!match) continue;
    const action = pattern.action === 'approval' ? match[1] : pattern.action;
    const idValue = pattern.action === 'approval' ? match[2] : match[1];
    const entityId = Number(idValue);
    if (ACTIONS[pattern.namespace].has(action) && Number.isSafeInteger(entityId)) {
      return { namespace: pattern.namespace, action, entityId };
    }
  }
  return null;
}
