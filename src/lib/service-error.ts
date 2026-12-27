import { ApiError } from '@/lib/api';

/** Something went wrong at a service the user connected; the message is for the user. */
export class ServiceError extends Error {
  constructor(
    message: string,
    /** The key or sign-in no longer works: it has to be entered again. */
    public readonly signIn = false,
  ) {
    super(message);
    this.name = 'ServiceError';
  }
}

/** What to tell the user about any failure of a connected service. */
export function serviceMessage(error: unknown, service: string): string {
  if (error instanceof ServiceError) return error.message;
  if (error instanceof ApiError) return `${service} sent an answer Hive can’t use.`;
  if (error instanceof SyntaxError) return `${service} sent an answer Hive can’t read.`;
  return `Can’t reach ${service}. Check your connection.`;
}
