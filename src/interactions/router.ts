import type {
  ButtonInteraction,
  Interaction,
  ModalSubmitInteraction,
  StringSelectMenuInteraction,
} from 'discord.js';
import { handleModalSubmit as handleAnnounceModal } from '../commands/announce';
import { handleModalSubmit as handleEditModal } from '../commands/edit';
import { handleModalSubmit as handleFeedbackModal } from '../commands/feedback';
import { commandRegistry } from '../commands/registry';
import { handleApprovalButton } from '../handlers/approvalButtons';
import {
  handleAnnouncementFeedbackModal,
  handleButtonInteraction,
} from '../handlers/buttonInteractions';
import { handleChallengeButton, handleChallengeModalSubmit } from '../handlers/challengeSubmission';
import { logger } from '../lib/logger';
import { parseCustomId } from './customId';
import { enforceCommandGuards } from './guards';

interface ComponentHandler<T> {
  matches(interaction: T): boolean;
  execute(interaction: T): Promise<void>;
}

export const contextMenuRegistry = new Map<string, (interaction: Interaction) => Promise<void>>();
export const autocompleteRegistry = new Map<string, (interaction: Interaction) => Promise<void>>();

export const modalRegistry: ReadonlyArray<ComponentHandler<ModalSubmitInteraction>> = [
  {
    matches: ({ customId }) => customId === 'announcement:create' || customId === 'announce-modal',
    execute: handleAnnounceModal,
  },
  {
    matches: ({ customId }) => customId === 'feedback-modal',
    execute: handleFeedbackModal,
  },
  {
    matches: ({ customId }) => {
      const parsed = parseCustomId(customId);
      return parsed?.namespace === 'announcement' && parsed.action === 'edit';
    },
    execute: handleEditModal,
  },
  {
    matches: ({ customId }) => {
      const parsed = parseCustomId(customId);
      return parsed?.namespace === 'announcement' && parsed.action === 'feedback';
    },
    execute: handleAnnouncementFeedbackModal,
  },
  {
    matches: ({ customId }) => {
      const parsed = parseCustomId(customId);
      return parsed?.namespace === 'challenge' && parsed.action === 'answer';
    },
    execute: handleChallengeModalSubmit,
  },
];

export const buttonRegistry: ReadonlyArray<ComponentHandler<ButtonInteraction>> = [
  {
    matches: ({ customId }) => {
      const parsed = parseCustomId(customId);
      return parsed?.namespace === 'announcement' && ['approve', 'reject'].includes(parsed.action);
    },
    execute: handleApprovalButton,
  },
  {
    matches: ({ customId }) => {
      const parsed = parseCustomId(customId);
      return parsed?.namespace === 'challenge' && parsed.action === 'submit';
    },
    execute: handleChallengeButton,
  },
  {
    matches: ({ customId }) => parseCustomId(customId)?.namespace === 'announcement',
    execute: handleButtonInteraction,
  },
];

export const selectMenuRegistry: ReadonlyArray<ComponentHandler<StringSelectMenuInteraction>> = [];

export async function routeInteraction(interaction: Interaction): Promise<void> {
  const started = Date.now();
  if (interaction.isChatInputCommand()) {
    const command = commandRegistry.get(interaction.commandName);
    if (!command) return;
    enforceCommandGuards(command, interaction);
    await command.execute(interaction);
    logger.info(
      {
        event: 'command.completed',
        commandName: interaction.commandName,
        guildId: interaction.guildId,
        channelId: interaction.channelId,
        userId: interaction.user.id,
        durationMs: Date.now() - started,
      },
      'Command completed',
    );
    return;
  }

  if (interaction.isModalSubmit()) {
    const handler = modalRegistry.find((candidate) => candidate.matches(interaction));
    if (handler) await handler.execute(interaction);
    return;
  }

  if (interaction.isButton()) {
    const handler = buttonRegistry.find((candidate) => candidate.matches(interaction));
    if (handler) await handler.execute(interaction);
    return;
  }

  if (interaction.isStringSelectMenu()) {
    const handler = selectMenuRegistry.find((candidate) => candidate.matches(interaction));
    if (handler) await handler.execute(interaction);
  }
}
