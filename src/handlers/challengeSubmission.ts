import { DateTime } from 'luxon';
import {
  ActionRowBuilder,
  type ButtonInteraction,
  ModalBuilder,
  type ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { AdministrationRepository, ChallengesRepository } from '../lib/db';
import { buildCustomId, parseCustomId } from '../interactions/customId';
import { UserInputError } from '../lib/errors';
import { evaluateSubmission } from '../lib/gemini';

const challenges = new ChallengesRepository();
const administration = new AdministrationRepository();
const DIFFICULTY_POINTS = { easy: 5, medium: 10, hard: 15 } as const;

export async function handleChallengeButton(interaction: ButtonInteraction): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (parsed?.namespace !== 'challenge' || parsed.action !== 'submit') return;
  if (!interaction.guildId) throw new UserInputError('This challenge is no longer available.');
  const challenge = challenges.findById(interaction.guildId, parsed.entityId);
  if (!challenge) {
    await interaction.reply({ content: 'This challenge is no longer available.', ephemeral: true });
    return;
  }
  if (challenges.hasSubmitted(interaction.guildId, challenge.id, interaction.user.id)) {
    await interaction.reply({
      content: 'You already submitted an answer for this challenge.',
      ephemeral: true,
    });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId(buildCustomId('challenge', 'answer', challenge.id))
    .setTitle('Submit your answer');
  const input = new TextInputBuilder()
    .setCustomId('answer')
    .setLabel('Your answer or approach')
    .setStyle(TextInputStyle.Paragraph)
    .setMinLength(3)
    .setMaxLength(4_000)
    .setRequired(true);
  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  await interaction.showModal(modal);
}

export async function handleChallengeModalSubmit(
  interaction: ModalSubmitInteraction,
): Promise<void> {
  const parsed = parseCustomId(interaction.customId);
  if (parsed?.namespace !== 'challenge' || parsed.action !== 'answer') return;
  if (!interaction.guildId) throw new UserInputError('This challenge is no longer available.');
  const challenge = challenges.findById(interaction.guildId, parsed.entityId);
  if (!challenge) {
    await interaction.reply({ content: 'This challenge is no longer available.', ephemeral: true });
    return;
  }
  if (challenges.hasSubmitted(interaction.guildId, challenge.id, interaction.user.id)) {
    await interaction.reply({
      content: 'You already submitted an answer for this challenge.',
      ephemeral: true,
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });
  const answerText = interaction.fields.getTextInputValue('answer').trim();
  const evaluation = await evaluateSubmission(
    challenge.question,
    challenge.expected_approach,
    answerText,
  );
  const timezone = administration.getGuildSettings(interaction.guildId)?.timezone ?? 'Asia/Manila';
  const now = DateTime.now().setZone(timezone);
  const result = challenges.recordSubmission({
    guildId: interaction.guildId,
    challengeId: challenge.id,
    userId: interaction.user.id,
    answerText,
    isCorrect: evaluation.correct,
    basePoints: DIFFICULTY_POINTS[challenge.difficulty],
    solvedDate: now.toISODate()!,
    previousDate: now.minus({ days: 1 }).toISODate()!,
  });

  if (!result.accepted) {
    await interaction.editReply({ content: 'Your answer was already recorded.' });
    return;
  }
  const points =
    evaluation.correct && result.firstBlood
      ? DIFFICULTY_POINTS[challenge.difficulty] + 5
      : evaluation.correct
        ? DIFFICULTY_POINTS[challenge.difficulty]
        : 0;
  const verdict = evaluation.correct ? `Correct — ${points} points awarded.` : 'Not quite.';
  const notes = [
    result.firstBlood ? 'First correct answer bonus included.' : '',
    result.streak > 1 ? `${result.streak}-day streak.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  await interaction.editReply({
    content: `${verdict}${notes ? ` ${notes}` : ''}\n\n_${evaluation.feedback}_`,
  });
}
