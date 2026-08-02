import { Interaction } from 'discord.js';

export function validateEnvironment() {
  const required = ['DISCORD_TOKEN', 'DISCORD_CLIENT_ID', 'DISCORD_GUILD_ID', 'DISCORD_ANNOUNCEMENT_CHANNEL_ID', 'GEMINI_API_KEY', 'OWNER_ID'] as const;
  const missing = required.filter((name) => !process.env[name]?.trim());

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}

export function sanitizeDiscordText(value: string) {
  return value.replace(/@everyone/gi, '@everyone').replace(/@here/gi, '@here');
}

export function isOwnerOrAuthorizedRole(interaction: Pick<Interaction, 'user' | 'member'>) {
  if (interaction.user.id === process.env.OWNER_ID) {
    return true;
  }

  const ownerRoleId = process.env.DISCORD_OWNER_ROLE_ID;
  if (!ownerRoleId || !interaction.member) {
    return false;
  }

  const memberWithRoles = interaction.member as typeof interaction.member & { roles?: { cache?: { has: (id: string) => boolean } } };
  return Boolean(memberWithRoles.roles?.cache?.has(ownerRoleId));
}
