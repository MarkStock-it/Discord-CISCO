import { PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { beforeEach, describe, expect, it } from 'vitest';
import type { BotCommand } from '../src/commands/types';
import { enforceCommandGuards, isOwnerOrAuthorizedRole } from '../src/interactions/guards';
import { resetConfigForTests } from '../src/lib/config';

const ownerId = '223456789012345678';
const managerRoleId = '323456789012345678';
const command: BotCommand = {
  data: new SlashCommandBuilder().setName('protected').setDescription('Protected command'),
  execute: () => Promise.resolve(),
  guildOnly: true,
  adminOnly: true,
};

beforeEach(() => {
  Object.assign(process.env, {
    DISCORD_TOKEN: 'a'.repeat(40),
    DISCORD_CLIENT_ID: '123456789012345678',
    DISCORD_GUILD_ID: '123456789012345678',
    DISCORD_ANNOUNCEMENT_CHANNEL_ID: '123456789012345678',
    OWNER_ID: ownerId,
    DISCORD_OWNER_ROLE_ID: managerRoleId,
  });
  resetConfigForTests();
});

describe('permission guards', () => {
  it('recognizes owner and configured role without granting unrelated users', () => {
    expect(isOwnerOrAuthorizedRole({ user: { id: ownerId }, member: null } as never)).toBe(true);
    expect(
      isOwnerOrAuthorizedRole({
        user: { id: '423456789012345678' },
        member: { roles: [managerRoleId] },
      } as never),
    ).toBe(true);
    expect(
      isOwnerOrAuthorizedRole({
        user: { id: '423456789012345678' },
        member: { roles: [] },
      } as never),
    ).toBe(false);
  });

  it('rejects admin commands for ordinary members', () => {
    const interaction = {
      inGuild: () => true,
      guildId: '123456789012345678',
      commandName: 'protected',
      user: { id: '423456789012345678' },
      member: { roles: [] },
      memberPermissions: { has: () => false },
    };
    expect(() => enforceCommandGuards(command, interaction as never)).toThrow(
      /administrator|manager/i,
    );
  });

  it('enforces explicit Discord permissions', () => {
    const permissionCommand: BotCommand = {
      ...command,
      adminOnly: false,
      requiredPermissions: [PermissionFlagsBits.ManageMessages],
    };
    const interaction = {
      inGuild: () => true,
      guildId: '123456789012345678',
      commandName: 'protected',
      user: { id: ownerId },
      member: { roles: [] },
      memberPermissions: { has: () => false },
    };
    expect(() => enforceCommandGuards(permissionCommand, interaction as never)).toThrow(
      /permission/i,
    );
  });
});
