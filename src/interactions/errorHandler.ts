import type { Interaction } from 'discord.js';
import { BotError } from '../lib/errors';
import { logger, toErrorContext } from '../lib/logger';

export async function handleInteractionError(
  interaction: Interaction,
  error: unknown,
): Promise<void> {
  const context = {
    event: 'interaction.failed',
    interactionId: interaction.id,
    guildId: interaction.guildId,
    channelId: interaction.channelId,
    userId: interaction.user.id,
    ...toErrorContext(error),
  };

  if (error instanceof BotError) {
    logger.warn({ ...context, botErrorCode: error.code }, 'Interaction rejected');
  } else {
    logger.error(context, 'Interaction failed');
  }

  if (!interaction.isRepliable()) return;
  const content =
    error instanceof BotError
      ? error.userMessage
      : 'Something went wrong while handling that request. Please try again in a moment.';
  if (interaction.deferred || interaction.replied) {
    await interaction.followUp({ content, ephemeral: true }).catch(() => undefined);
  } else {
    await interaction.reply({ content, ephemeral: true }).catch(() => undefined);
  }
}
