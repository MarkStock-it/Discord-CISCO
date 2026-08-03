import type Database from 'better-sqlite3';
import { getDatabase } from '../connection';

export interface ChallengeRow {
  id: number;
  guild_id: string;
  question: string;
  expected_approach: string;
  difficulty: 'easy' | 'medium' | 'hard';
  topic: string;
  posted_channel_id: string | null;
  posted_message_id: string | null;
  first_blood_user_id: string | null;
  created_at: string;
}

export interface SubmissionResult {
  accepted: boolean;
  firstBlood: boolean;
  streak: number;
}

export class ChallengesRepository {
  constructor(private readonly database: Database.Database = getDatabase()) {}

  create(
    guildId: string,
    input: {
      question: string;
      expectedApproach: string;
      difficulty: ChallengeRow['difficulty'];
      topic: string;
    },
  ): number {
    const result = this.database
      .prepare(
        `INSERT INTO challenges (
          guild_id, question, expected_approach, difficulty, topic, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
      )
      .run(
        guildId,
        input.question,
        input.expectedApproach,
        input.difficulty,
        input.topic,
        new Date().toISOString(),
      );
    return Number(result.lastInsertRowid);
  }

  setPosted(guildId: string, id: number, channelId: string, messageId: string): void {
    this.database
      .prepare(
        `UPDATE challenges SET posted_channel_id = ?, posted_message_id = ?
         WHERE guild_id = ? AND id = ?`,
      )
      .run(channelId, messageId, guildId, id);
  }

  findById(guildId: string, id: number): ChallengeRow | undefined {
    return this.database
      .prepare('SELECT * FROM challenges WHERE guild_id = ? AND id = ?')
      .get(guildId, id) as ChallengeRow | undefined;
  }

  recentTopics(guildId: string, days = 7): string[] {
    const rows = this.database
      .prepare(
        `SELECT DISTINCT topic FROM challenges
         WHERE guild_id = ? AND created_at >= datetime('now', ?)`,
      )
      .all(guildId, `-${days} days`) as Array<{ topic: string }>;
    return rows.map((row) => row.topic);
  }

  hasSubmitted(guildId: string, challengeId: number, userId: string): boolean {
    return Boolean(
      this.database
        .prepare(
          `SELECT 1 FROM challenge_submissions
           WHERE guild_id = ? AND challenge_id = ? AND user_id = ?`,
        )
        .get(guildId, challengeId, userId),
    );
  }

  recordSubmission(input: {
    guildId: string;
    challengeId: number;
    userId: string;
    answerText: string;
    isCorrect: boolean;
    basePoints: number;
    solvedDate: string;
    previousDate: string;
  }): SubmissionResult {
    const submit = this.database.transaction((): SubmissionResult => {
      if (this.hasSubmitted(input.guildId, input.challengeId, input.userId)) {
        return { accepted: false, firstBlood: false, streak: 0 };
      }

      let firstBlood = false;
      let points = 0;
      if (input.isCorrect) {
        firstBlood =
          this.database
            .prepare(
              `UPDATE challenges SET first_blood_user_id = ?
               WHERE guild_id = ? AND id = ? AND first_blood_user_id IS NULL`,
            )
            .run(input.userId, input.guildId, input.challengeId).changes === 1;
        points = input.basePoints + (firstBlood ? 5 : 0);
      }

      this.database
        .prepare(
          `INSERT INTO challenge_submissions (
            guild_id, challenge_id, user_id, answer_text, is_correct, points_awarded, submitted_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          input.guildId,
          input.challengeId,
          input.userId,
          input.answerText,
          input.isCorrect ? 1 : 0,
          points,
          new Date().toISOString(),
        );

      if (!input.isCorrect) {
        return { accepted: true, firstBlood: false, streak: 0 };
      }

      const existing = this.database
        .prepare(
          'SELECT streak, last_solved_date FROM guild_scores WHERE guild_id = ? AND user_id = ?',
        )
        .get(input.guildId, input.userId) as
        { streak: number; last_solved_date: string | null } | undefined;
      const streak =
        existing?.last_solved_date === input.solvedDate
          ? existing.streak
          : existing?.last_solved_date === input.previousDate
            ? existing.streak + 1
            : 1;

      this.database
        .prepare(
          `INSERT INTO guild_scores (guild_id, user_id, points, streak, last_solved_date)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(guild_id, user_id) DO UPDATE SET
             points = guild_scores.points + excluded.points,
             streak = excluded.streak,
             last_solved_date = excluded.last_solved_date`,
        )
        .run(input.guildId, input.userId, points, streak, input.solvedDate);

      this.database
        .prepare(
          `INSERT INTO score_ledger (
            guild_id, user_id, amount, reason, source_type, source_id
          ) VALUES (?, ?, ?, ?, 'challenge', ?)`,
        )
        .run(
          input.guildId,
          input.userId,
          points,
          firstBlood
            ? 'Correct challenge submission with first answer bonus'
            : 'Correct challenge submission',
          String(input.challengeId),
        );

      return { accepted: true, firstBlood, streak };
    });

    return submit();
  }

  getScore(
    guildId: string,
    userId: string,
  ):
    | { user_id: string; points: number; streak: number; last_solved_date: string | null }
    | undefined {
    return this.database
      .prepare('SELECT * FROM guild_scores WHERE guild_id = ? AND user_id = ?')
      .get(guildId, userId) as
      | { user_id: string; points: number; streak: number; last_solved_date: string | null }
      | undefined;
  }

  leaderboard(
    guildId: string,
    limit = 10,
  ): Array<{ user_id: string; points: number; streak: number }> {
    return this.database
      .prepare(
        'SELECT user_id, points, streak FROM guild_scores WHERE guild_id = ? ORDER BY points DESC LIMIT ?',
      )
      .all(guildId, limit) as Array<{ user_id: string; points: number; streak: number }>;
  }

  archiveAndReset(guildId: string, month: string): Array<{ user_id: string; points: number }> {
    const archive = this.database.transaction(() => {
      const alreadyArchived = this.database
        .prepare('SELECT 1 FROM monthly_archive WHERE guild_id = ? AND month = ? LIMIT 1')
        .get(guildId, month);
      if (alreadyArchived) return [];
      const rows = this.database
        .prepare('SELECT user_id, points FROM guild_scores WHERE guild_id = ? ORDER BY points DESC')
        .all(guildId) as Array<{ user_id: string; points: number }>;
      const insert = this.database.prepare(
        `INSERT OR IGNORE INTO monthly_archive (
          guild_id, month, user_id, points, rank, archived_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
      );
      const now = new Date().toISOString();
      rows.forEach((row, index) =>
        insert.run(guildId, month, row.user_id, row.points, index + 1, now),
      );
      this.database
        .prepare(
          'UPDATE guild_scores SET points = 0, streak = 0, last_solved_date = NULL WHERE guild_id = ?',
        )
        .run(guildId);
      return rows.slice(0, 3);
    });
    return archive();
  }
}
