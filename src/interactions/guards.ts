import { PermissionFlagsBits, type ChatInputCommandInteraction } from 'discord.js';
import type { BotCommand } from '../commands/types';
import { getConfig } from '../lib/config';
import { PermissionError, UserInputError } from '../lib/errors';
import { CooldownStore } from './cooldowns';

const cooldowns = new CooldownStore();

export function isOwnerOrAuthorizedRole(
  interaction: Pick<ChatInputCommandInteraction, 'user' | 'member'>,
): boolean {
  const config = getConfig();
  if (interaction.user.id === config.OWNER_ID) return true;
  if (!config.DISCORD_OWNER_ROLE_ID || !interaction.member || !('roles' in interaction.member)) {
    return false;
  }
  const roles = interaction.member.roles;
  return Array.isArray(roles)
    ? roles.includes(config.DISCORD_OWNER_ROLE_ID)
    : roles.cache.has(config.DISCORD_OWNER_ROLE_ID);
}

export function enforceCommandGuards(
  command: BotCommand,
  interaction: ChatInputCommandInteraction,
): void {
  if (command.guildOnly && !interaction.inGuild()) {
    throw new UserInputError('This command can only be used in a server.');
  }

  if (command.ownerOnly && interaction.user.id !== getConfig().OWNER_ID) {
    throw new PermissionError('Only the bot owner can use this command.');
  }

  if (command.adminOnly && !isOwnerOrAuthorizedRole(interaction)) {
    const hasAdministrator = interaction.memberPermissions?.has(PermissionFlagsBits.Administrator);
    if (!hasAdministrator) {
      throw new PermissionError(
        'Only a server administrator or configured bot manager can use this command.',
      );
    }
  }

  if (
    command.requiredPermissions?.length &&
    !interaction.memberPermissions?.has(command.requiredPermissions)
  ) {
    throw new PermissionError('You are missing a Discord permission required by this command.');
  }

  if (command.cooldownSeconds) {
    const key = `${interaction.guildId ?? 'dm'}:${interaction.user.id}:${interaction.commandName}`;
    const remaining = cooldowns.consume(key, command.cooldownSeconds);
    if (remaining > 0) {
      throw new UserInputError(
        `Please wait ${Math.ceil(remaining / 1_000)} seconds before using this command again.`,
      );
    }
  }
}
