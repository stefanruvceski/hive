/** The user pressed Cancel. Named like the error `fetch` throws for it. */
export class StoppedError extends Error {
  constructor() {
    super('Stopped');
    this.name = 'AbortError';
  }
}

/** Between two long steps: lets the screen draw and a press on Cancel through. */
export async function breathe(signal?: AbortSignal): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  if (signal?.aborted) throw new StoppedError();
}

/** What something that takes a while is made with: a way to stop it, and how far it is, from 0 to 1. */
export type Making = { signal: AbortSignal; onProgress: (share: number) => void };
