/**
 * Compatibility facade for existing feature modules.
 *
 * New code should depend on a repository class directly. Keeping this file prevents
 * a risky all-at-once rewrite of stable command modules while persistence is split.
 */
export {
  AnnouncementsRepository,
  type AnnouncementInput,
  type AnnouncementRow,
} from '../database/repositories/announcements.repository';
export { CommunityRepository } from '../database/repositories/community.repository';
export {
  ChallengesRepository,
  type ChallengeRow,
  type SubmissionResult,
} from '../database/repositories/challenges.repository';
export {
  AdministrationRepository,
  type GuildSettings,
} from '../database/repositories/administration.repository';
export { getDatabase as getDb } from '../database/connection';
