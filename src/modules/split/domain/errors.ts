// Errors Split shows to the user. Pure; tested in errors.test.ts.

/** A save refused for a reason the user can fix; its message is written for them. */
export class SplitInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SplitInputError';
  }
}

/** What a form shows for a failed save: our own reason, never a database message. */
export function saveErrorText(error: unknown): string {
  return error instanceof SplitInputError ? error.message : 'Could not save. Try again.';
}
