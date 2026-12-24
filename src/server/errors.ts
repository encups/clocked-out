/** An expected failure with a message that is safe and useful to show a player. */
export class AppError extends Error {
  constructor(public code: string, message: string, public status = 400) { super(message); }
}
