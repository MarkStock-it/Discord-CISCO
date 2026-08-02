import 'dotenv/config';
import { Client, Collection, GatewayIntentBits, Events, REST, Routes } from 'discord.js';
import { validateEnvironment } from './lib/config';

validateEnvironment();

import { data as announceCommand, execute as executeAnnounce, handleModalSubmit as handleAnnounceModal } from './commands/announce';
import { data as feedbackCommand, execute as executeFeedback, handleModalSubmit as handleFeedbackModal } from './commands/feedback';
import { data as editCommand, execute as executeEdit, handleModalSubmit as handleEditModal } from './commands/edit';
import { data as deleteCommand, execute as executeDelete } from './commands/delete';
import { data as findCommand, execute as executeFind } from './commands/find';
import { data as rsvpCommand, execute as executeRsvps } from './commands/rsvps';
import { data as digestCommand, execute as executeDigest } from './commands/digest';
import { data as leaderboardCommand, execute as executeLeaderboard } from './commands/leaderboard';
import { data as myscoreCommand, execute as executeMyscore } from './commands/myscore';
import { data as challengeCommand, execute as executeChallenge } from './commands/challenge';
import { handleButtonInteraction, handleAnnouncementFeedbackModal } from './handlers/buttonInteractions';
import { handleApprovalButton } from './handlers/approvalButtons';
import { handleRoleSelect } from './handlers/roleSelect';
import { handleDmMessage } from './handlers/dmMessages';
import { handleReactionAdd, handleReactionRemove } from './handlers/reactionEvents';
import { handleChallengeButton, handleChallengeModalSubmit } from './handlers/challengeSubmission';
import { startReminderJob } from './jobs/reminderJob';
import { startDigestJob } from './jobs/digestJob';
import { scheduleDailyChallenge } from './jobs/dailyChallengeJob';
import { scheduleMonthlyReset } from './jobs/monthlyResetJob';

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.DirectMessages, GatewayIntentBits.GuildMessageReactions],
}) as Client & { commands: Collection<string, unknown> };

client.commands = new Collection();

const commands = [announceCommand.toJSON(), feedbackCommand.toJSON(), editCommand.toJSON(), deleteCommand.toJSON(), findCommand.toJSON(), rsvpCommand.toJSON(), digestCommand.toJSON(), leaderboardCommand.toJSON(), myscoreCommand.toJSON(), challengeCommand.toJSON()];

async function registerCommands() {
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN || '');
  const guildId = process.env.DISCORD_GUILD_ID;
  if (!guildId) {
    throw new Error('DISCORD_GUILD_ID is required');
  }
  await rest.put(Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID || '', guildId), { body: commands });
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
  await registerCommands();
  console.log('Registered slash commands');
  startReminderJob(readyClient);
  startDigestJob(readyClient);
  scheduleDailyChallenge(readyClient);
  scheduleMonthlyReset(readyClient);
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === 'announce') {
        await executeAnnounce(interaction);
        return;
      }
      if (interaction.commandName === 'feedback') {
        await executeFeedback(interaction);
        return;
      }
      if (interaction.commandName === 'edit') {
        await executeEdit(interaction);
        return;
      }
      if (interaction.commandName === 'delete') {
        await executeDelete(interaction);
        return;
      }
      if (interaction.commandName === 'find') {
        await executeFind(interaction);
        return;
      }
      if (interaction.commandName === 'rsvps') {
        await executeRsvps(interaction);
        return;
      }
      if (interaction.commandName === 'digest') {
        await executeDigest(interaction);
        return;
      }
      if (interaction.commandName === 'leaderboard') {
        await executeLeaderboard(interaction);
        return;
      }
      if (interaction.commandName === 'myscore') {
        await executeMyscore(interaction);
        return;
      }
      if (interaction.commandName === 'challenge') {
        await executeChallenge(interaction);
        return;
      }
    }

    if (interaction.isStringSelectMenu()) {
      await handleRoleSelect(interaction);
      return;
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId.startsWith('challenge_answer_')) {
        await handleChallengeModalSubmit(interaction);
        return;
      }
      if (interaction.customId === 'announce-modal') {
        await handleAnnounceModal(interaction);
        return;
      }
      if (interaction.customId.startsWith('edit-modal:')) {
        await handleEditModal(interaction);
        return;
      }
      if (interaction.customId === 'feedback-modal' || interaction.customId.startsWith('feedback-announcement:')) {
        if (interaction.customId === 'feedback-modal') {
          await handleFeedbackModal(interaction);
        } else {
          await handleAnnouncementFeedbackModal(interaction);
        }
        return;
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId.startsWith('challenge_submit_')) {
        await handleChallengeButton(interaction);
        return;
      }
      if (interaction.customId.startsWith('approval:')) {
        await handleApprovalButton(interaction);
        return;
      }
      await handleButtonInteraction(interaction);
    }
  } catch (error) {
    console.error('Interaction handling failed:', error);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: 'Something went wrong while handling that request. Please try again in a moment.', ephemeral: true });
    }
  }
});

client.on(Events.MessageReactionAdd, async (reaction, user) => {
  try {
    await handleReactionAdd(reaction, user);
  } catch (error) {
    console.error('Reaction add handling failed:', error);
  }
});

client.on(Events.MessageReactionRemove, async (reaction, user) => {
  try {
    await handleReactionRemove(reaction, user);
  } catch (error) {
    console.error('Reaction remove handling failed:', error);
  }
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (message.channel.isDMBased()) {
      await handleDmMessage(message);
    }
  } catch (error) {
    console.error('DM handling failed:', error);
  }
});

void client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error('Failed to log in to Discord:', error);
});
