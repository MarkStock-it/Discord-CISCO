import 'dotenv/config';
import { Client, Events, GatewayIntentBits, Partials, REST, Routes } from 'discord.js';
import { commands } from './commands/registry';
import { checkDatabaseHealth, closeDatabase, getDatabase } from './database/connection';
import { handleDmMessage } from './handlers/dmMessages';
import { handleReactionAdd, handleReactionRemove } from './handlers/reactionEvents';
import { handleInteractionError } from './interactions/errorHandler';
import { routeInteraction } from './interactions/router';
import { scheduleDailyChallenge } from './jobs/dailyChallengeJob';
import { scheduleBackup } from './jobs/backupJob';
import { startDigestJob } from './jobs/digestJob';
import { jobManager } from './jobs/jobManager';
import { scheduleMonthlyReset } from './jobs/monthlyResetJob';
import { startReminderJob } from './jobs/reminderJob';
import { validateEnvironment } from './lib/config';
import { logger, toErrorContext } from './lib/logger';

const config = validateEnvironment();
getDatabase();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.DirectMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
  ],
  partials: [Partials.Channel, Partials.Message, Partials.Reaction, Partials.User],
  allowedMentions: { parse: [], repliedUser: false },
});

async function registerCommands(): Promise<void> {
  const rest = new REST({ version: '10' }).setToken(config.DISCORD_TOKEN);
  await rest.put(
    Routes.applicationGuildCommands(config.DISCORD_CLIENT_ID, config.DISCORD_GUILD_ID),
    {
      body: commands.map((command) => command.data.toJSON()),
    },
  );
}

async function onReady(readyClient: Client<true>): Promise<void> {
  try {
    await registerCommands();
    const health = checkDatabaseHealth();
    logger.info(
      {
        event: 'application.ready',
        botUserId: readyClient.user.id,
        commandCount: commands.length,
        guildCount: readyClient.guilds.cache.size,
        databaseIntegrity: health.integrity,
        foreignKeyViolations: health.foreignKeyViolations,
        aiConfigured: Boolean(config.GEMINI_API_KEY),
      },
      'Discord bot ready',
    );
    startReminderJob(readyClient);
    startDigestJob(readyClient, config.DISCORD_GUILD_ID);
    scheduleDailyChallenge(readyClient, config.DISCORD_GUILD_ID);
    scheduleMonthlyReset(readyClient, config.DISCORD_GUILD_ID);
    scheduleBackup();
    if (config.NODE_ENV === 'production' && !config.BACKUPS_ENABLED) {
      logger.warn(
        { event: 'database.backup.disabled' },
        'Automated database backups are disabled in production',
      );
    }
  } catch (error) {
    logger.fatal(
      { event: 'startup.failed', ...toErrorContext(error) },
      'Startup initialization failed',
    );
    await shutdown('startup-failure', 1);
  }
}

async function onInteraction(interaction: Parameters<typeof routeInteraction>[0]): Promise<void> {
  try {
    await routeInteraction(interaction);
  } catch (error) {
    await handleInteractionError(interaction, error);
  }
}

client.once(Events.ClientReady, (readyClient) => {
  void onReady(readyClient);
});
client.on(Events.InteractionCreate, (interaction) => {
  void onInteraction(interaction);
});

client.on(Events.MessageReactionAdd, (reaction, user) => {
  try {
    handleReactionAdd(reaction, user);
  } catch (error) {
    logger.error(
      { event: 'reaction.add.failed', ...toErrorContext(error) },
      'Reaction handler failed',
    );
  }
});

client.on(Events.MessageReactionRemove, (reaction, user) => {
  try {
    handleReactionRemove(reaction, user);
  } catch (error) {
    logger.error(
      { event: 'reaction.remove.failed', ...toErrorContext(error) },
      'Reaction handler failed',
    );
  }
});

async function onMessage(message: Parameters<typeof handleDmMessage>[0]): Promise<void> {
  if (!message.channel.isDMBased()) return;
  try {
    await handleDmMessage(message);
  } catch (error) {
    logger.error({ event: 'dm.failed', ...toErrorContext(error) }, 'DM handler failed');
  }
}

client.on(Events.MessageCreate, (message) => {
  void onMessage(message);
});

client.on(Events.Error, (error) => {
  logger.error({ event: 'discord.client.error', ...toErrorContext(error) }, 'Discord client error');
});

let shuttingDown = false;
async function shutdown(reason: string, exitCode = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info({ event: 'application.shutdown', reason }, 'Shutting down');
  jobManager.stopAll();
  await client.destroy();
  closeDatabase();
  process.exitCode = exitCode;
}

process.once('SIGINT', () => {
  void shutdown('SIGINT');
});
process.once('SIGTERM', () => {
  void shutdown('SIGTERM');
});
process.on('unhandledRejection', (error) => {
  logger.error(
    { event: 'process.unhandled_rejection', ...toErrorContext(error) },
    'Unhandled promise rejection',
  );
});
process.on('uncaughtException', (error) => {
  logger.fatal(
    { event: 'process.uncaught_exception', ...toErrorContext(error) },
    'Uncaught exception',
  );
  void shutdown('uncaught-exception', 1);
});

void client.login(config.DISCORD_TOKEN).catch(async (error: unknown) => {
  logger.fatal({ event: 'discord.login.failed', ...toErrorContext(error) }, 'Discord login failed');
  await shutdown('login-failure', 1);
});
