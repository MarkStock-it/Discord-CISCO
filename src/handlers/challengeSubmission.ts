import {
  ActionRowBuilder,
  ButtonInteraction,
  ModalBuilder,
  ModalSubmitInteraction,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import {
  getChallenge,
  hasSubmitted,
  insertSubmission,
  markFirstBlood,
  upsertScoreOnCorrectSolve,
} from '../lib/db';
import { evaluateSubmission } from '../lib/gemini';

const DIFFICULTY_POINTS: Record<string, number> = { easy: 5, medium: 10, hard: 15 };

export async function handleChallengeButton(interaction: ButtonInteraction) {
  const challengeId = Number(interaction.customId.replace('challenge_submit_', ''));
  const challenge = getChallenge(challengeId);

  if (!challenge) {
    await interaction.reply({ content: 'This challenge is no longer available.', ephemeral: true });
    return;
  }

  if (hasSubmitted(challengeId, interaction.user.id)) {
    await interaction.reply({ content: "You've already submitted an answer for this one.", ephemeral: true });
    return;
  }

  const modal = new ModalBuilder()
    .setCustomId(`challenge_answer_${challengeId}`)
    .setTitle('Submit Your Answer');

  const input = new TextInputBuilder()
    .setCustomId('answer')
    .setLabel('Your answer / approach')
    .setStyle(TextInputStyle.Paragraph)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  await interaction.showModal(modal);
}

export async function handleChallengeModalSubmit(interaction: ModalSubmitInteraction) {
  const challengeId = Number(interaction.customId.replace('challenge_answer_', ''));
  const challenge = getChallenge(challengeId);

  if (!challenge) {
    await interaction.reply({ content: 'This challenge is no longer available.', ephemeral: true });
    return;
  }

  if (hasSubmitted(challengeId, interaction.user.id)) {
    await interaction.reply({ content: "You've already submitted an answer for this one.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const answerText = interaction.fields.getTextInputValue('answer');
  const { correct, feedback } = await evaluateSubmission(
    challenge.question,
    challenge.expected_approach,
    answerText,
  );

  let points = 0;
  let streakNote = '';
  let firstBloodNote = '';

  if (correct) {
    points = DIFFICULTY_POINTS[challenge.difficulty] ?? 5;

    if (!challenge.first_blood_user_id) {
      markFirstBlood(challengeId, interaction.user.id);
      points += 5;
      firstBloodNote = ' 🩸 First correct answer today — bonus points!';
    }

    const { streak } = upsertScoreOnCorrectSolve(interaction.user.id, points);
    if (streak > 1) {
      streakNote = ` 🔥 ${streak}-day streak!`;
    }
  }

  insertSubmission({
    challengeId,
    userId: interaction.user.id,
    answerText,
    isCorrect: correct,
    points,
  });

  const verdict = correct ? `✅ Correct! +${points} pts` : '❌ Not quite.';
  await interaction.editReply(`${verdict}${firstBloodNote}${streakNote}\n\n_${feedback}_`);
}
