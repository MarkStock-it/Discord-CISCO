import { StringSelectMenuBuilder, ActionRowBuilder, StringSelectMenuInteraction, ComponentType } from 'discord.js';

export async function createRoleSelect(interaction: any, announcementId: number) {
  const select = new StringSelectMenuBuilder()
    .setCustomId(`role-select:${announcementId}`)
    .setPlaceholder('Select a role to ping')
    .addOptions(
      interaction.guild.roles.cache.map((role: any) => ({
        label: role.name,
        value: role.id,
      })).slice(0, 25),
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(select);
  await interaction.followUp({ content: 'Choose a role to ping for this announcement.', components: [row], ephemeral: true });
}

export async function handleRoleSelect(interaction: StringSelectMenuInteraction) {
  if (!interaction.customId.startsWith('role-select:')) return;
  const announcementId = Number(interaction.customId.split(':')[1]);
  await interaction.reply({ content: `Role selected for announcement #${announcementId}.`, ephemeral: true });
}
