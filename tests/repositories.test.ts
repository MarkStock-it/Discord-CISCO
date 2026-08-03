import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AnnouncementsRepository } from '../src/database/repositories/announcements.repository';
import { ChallengesRepository } from '../src/database/repositories/challenges.repository';
import { CommunityRepository } from '../src/database/repositories/community.repository';
import { AdministrationRepository } from '../src/database/repositories/administration.repository';
import { createTestDatabase, OTHER_GUILD_ID, TEST_GUILD_ID } from './helpers';
import type Database from 'better-sqlite3';

let database: Database.Database;
let cleanup: () => void;

beforeEach(() => {
  ({ database, cleanup } = createTestDatabase());
});

afterEach(() => cleanup());

describe('repositories', () => {
  it('isolates announcements by guild and enforces unique RSVPs', () => {
    const announcements = new AnnouncementsRepository(database);
    const community = new CommunityRepository(database);
    const id = announcements.create({
      guildId: TEST_GUILD_ID,
      title: 'Test event',
      rawOverview: 'A sufficiently detailed event overview.',
      summary: 'Event summary',
      links: [{ label: 'Slides', url: 'https://example.com/slides' }],
      channelId: '323456789012345678',
    });

    expect(announcements.findById(TEST_GUILD_ID, id)?.title).toBe('Test event');
    expect(announcements.findById(TEST_GUILD_ID, id)?.links).toEqual([
      { label: 'Slides', url: 'https://example.com/slides' },
    ]);
    expect(announcements.findById(OTHER_GUILD_ID, id)).toBeUndefined();
    expect(community.setRsvp(TEST_GUILD_ID, id, '423456789012345678', true)).toBe(true);
    expect(community.setRsvp(TEST_GUILD_ID, id, '423456789012345678', true)).toBe(false);
    expect(community.getRsvps(TEST_GUILD_ID, id)).toHaveLength(1);
  });

  it('makes digest subscribe and unsubscribe operations idempotent', () => {
    const community = new CommunityRepository(database);
    expect(community.setDigestSubscription(TEST_GUILD_ID, '423456789012345678', true)).toBe(true);
    expect(community.setDigestSubscription(TEST_GUILD_ID, '423456789012345678', true)).toBe(false);
    expect(community.setDigestSubscription(TEST_GUILD_ID, '423456789012345678', false)).toBe(true);
    expect(community.setDigestSubscription(TEST_GUILD_ID, '423456789012345678', false)).toBe(false);
  });

  it('records submission, first-answer bonus, score, and ledger atomically', () => {
    const challenges = new ChallengesRepository(database);
    const challengeId = challenges.create(TEST_GUILD_ID, {
      question: 'Explain a queue with a concrete example.',
      expectedApproach: 'Describe FIFO and show enqueue and dequeue.',
      difficulty: 'medium',
      topic: 'queues',
    });
    const input = {
      guildId: TEST_GUILD_ID,
      challengeId,
      userId: '423456789012345678',
      answerText: 'FIFO: first item enqueued is the first dequeued.',
      isCorrect: true,
      basePoints: 10,
      solvedDate: '2026-08-03',
      previousDate: '2026-08-02',
    };

    expect(challenges.recordSubmission(input)).toEqual({
      accepted: true,
      firstBlood: true,
      streak: 1,
    });
    expect(challenges.recordSubmission(input).accepted).toBe(false);
    expect(challenges.getScore(TEST_GUILD_ID, input.userId)?.points).toBe(15);
    const ledger = database
      .prepare('SELECT amount FROM score_ledger WHERE guild_id = ? AND user_id = ?')
      .all(TEST_GUILD_ID, input.userId) as Array<{ amount: number }>;
    expect(ledger).toEqual([{ amount: 15 }]);
  });

  it('archives and resets a month only once', () => {
    const challenges = new ChallengesRepository(database);
    const challengeId = challenges.create(TEST_GUILD_ID, {
      question: 'Explain an array and give an example.',
      expectedApproach: 'Describe indexed contiguous values.',
      difficulty: 'easy',
      topic: 'arrays',
    });
    challenges.recordSubmission({
      guildId: TEST_GUILD_ID,
      challengeId,
      userId: '423456789012345678',
      answerText: 'An indexed sequence such as [1, 2].',
      isCorrect: true,
      basePoints: 5,
      solvedDate: '2026-07-31',
      previousDate: '2026-07-30',
    });

    expect(challenges.archiveAndReset(TEST_GUILD_ID, '2026-07')).toHaveLength(1);
    expect(challenges.archiveAndReset(TEST_GUILD_ID, '2026-07')).toEqual([]);
    expect(challenges.getScore(TEST_GUILD_ID, '423456789012345678')?.points).toBe(0);
  });

  it('stores per-guild settings and sanitized audit metadata', () => {
    const administration = new AdministrationRepository(database);
    const settings = administration.ensureGuildSettings(TEST_GUILD_ID, {
      announcementChannelId: '323456789012345678',
      requireApproval: false,
      timezone: 'Asia/Manila',
    });
    expect(settings.timezone).toBe('Asia/Manila');
    administration.updateGuildSetting(TEST_GUILD_ID, 'require_approval', 1);
    expect(administration.getGuildSettings(TEST_GUILD_ID)?.require_approval).toBe(1);
    administration.addAudit({
      guildId: TEST_GUILD_ID,
      actorUserId: '423456789012345678',
      action: 'settings.changed',
      metadata: { setting: 'require_approval' },
    });
    expect(administration.recentAudit(TEST_GUILD_ID, { action: 'settings.changed' })).toHaveLength(
      1,
    );
  });
});
