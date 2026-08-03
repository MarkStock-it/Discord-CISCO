import type { BotCommand } from './types';
import * as announce from './announce';
import * as audit from './audit';
import * as challenge from './challenge';
import * as deleteAnnouncement from './delete';
import * as digest from './digest';
import * as edit from './edit';
import * as feedback from './feedback';
import * as find from './find';
import * as leaderboard from './leaderboard';
import * as myscore from './myscore';
import * as rsvps from './rsvps';
import * as settings from './settings';
import * as system from './system';

export const commands = [
  announce.command,
  audit.command,
  challenge.command,
  deleteAnnouncement.command,
  digest.command,
  edit.command,
  feedback.command,
  find.command,
  leaderboard.command,
  myscore.command,
  rsvps.command,
  settings.command,
  system.command,
] satisfies BotCommand[];

export const commandRegistry = new Map(commands.map((command) => [command.data.name, command]));

if (commandRegistry.size !== commands.length) {
  throw new Error('Duplicate slash command name detected.');
}
