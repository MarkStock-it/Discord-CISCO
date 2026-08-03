export type BotErrorCode =
  | 'USER_INPUT'
  | 'PERMISSION'
  | 'MISSING_CONFIGURATION'
  | 'RATE_LIMIT'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INTERNAL';

export class BotError extends Error {
  constructor(
    public readonly code: BotErrorCode,
    message: string,
    public readonly userMessage: string = message,
  ) {
    super(message);
    this.name = 'BotError';
  }
}

export class UserInputError extends BotError {
  constructor(message: string) {
    super('USER_INPUT', message);
    this.name = 'UserInputError';
  }
}

export class PermissionError extends BotError {
  constructor(message = 'You do not have permission to use this action.') {
    super('PERMISSION', message);
    this.name = 'PermissionError';
  }
}

export class MissingConfigurationError extends BotError {
  constructor(message: string) {
    super('MISSING_CONFIGURATION', message);
    this.name = 'MissingConfigurationError';
  }
}
