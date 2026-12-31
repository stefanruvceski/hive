// The one way to a BOOX reader on the Wi-Fi: the native module beside the printer's, in
// modules/local-printer. Private addresses only, and only while the reader's Transfer screen is open
// (docs/decisions/0015).
import { requireOptionalNativeModule } from 'expo';

import { newId } from '@/utils/ids';

export type FoundReader = { name: string; host: string };

type Progress = { id: string; sent: number };
type LocalReaderModule = {
  find(timeoutMs: number): Promise<unknown>;
  upload(id: string, host: string, uri: string, name: string, fileType: number): Promise<void>;
  cancel(id: string): void;
  addListener(event: 'onProgress', listener: (event: Progress) => void): { remove(): void };
};

const native = () => requireOptionalNativeModule<LocalReaderModule>('LocalReader');

/** False on iOS, and in a Hive from before the native part. */
export const canReachReaders = (): boolean => native() !== null;

/**
 * - `unreachable`: nothing was sent, so trying again is safe.
 * - `no-answer`: the file may have arrived. Never send it again by itself.
 * - `refused`: the reader said no.
 * - `hidden`: the search heard a reader, but not its address.
 */
export type ReaderErrorKind =
  | 'unreachable'
  | 'no-answer'
  | 'refused'
  | 'hidden'
  | 'address'
  | 'file'
  | 'canceled'
  | 'unsupported';

/** Its message never carries the address or the book: it ends up in the error log. */
export class ReaderConnectionError extends Error {
  constructor(public readonly kind: ReaderErrorKind) {
    super(`Reader connection: ${kind}`);
    this.name = 'ReaderConnectionError';
  }
}

const kinds: Readonly<Record<string, ReaderErrorKind>> = {
  ERR_READER_UNREACHABLE: 'unreachable',
  ERR_READER_REFUSED: 'refused',
  ERR_READER_ADDRESS: 'address',
  ERR_READER_FILE: 'file',
  ERR_READER_CANCELED: 'canceled',
  ERR_READER_HIDDEN: 'hidden',
};

/** An error nobody expected counts as `no-answer`, the careful reading. */
function connectionError(error: unknown): ReaderConnectionError {
  const code = error instanceof Error && 'code' in error ? error.code : undefined;
  return new ReaderConnectionError((typeof code === 'string' && kinds[code]) || 'no-answer');
}

/** As long as BOOX's own app looks: a reader that saves its battery can take its time to answer. */
const SEARCH_MS = 25_000;

const isFound = (value: unknown): value is FoundReader =>
  typeof value === 'object' &&
  value !== null &&
  'name' in value &&
  typeof value.name === 'string' &&
  'host' in value &&
  typeof value.host === 'string';

/** Every reader that shows its Transfer screen right now; ends early once one was found. */
export async function findReaders(): Promise<FoundReader[]> {
  const module = native();
  if (!module) throw new ReaderConnectionError('unsupported');
  const found = await module.find(SEARCH_MS).catch((error: unknown) => {
    throw connectionError(error);
  });
  return Array.isArray(found) ? found.filter(isFound) : [];
}

/** What the reader does with a file. */
export const readerFileTypes = { book: 0, picture: 1 } as const;

export type ReaderFile = {
  host: string;
  /** A file in Hive's own folders; the native part refuses any other. */
  uri: string;
  /** What it is called on the reader. */
  name: string;
  type: keyof typeof readerFileTypes;
  /** 0 to 1, of what has left the phone. */
  onProgress?: (sent: number) => void;
  signal?: AbortSignal;
};

/** Sends one file. Resolves only once the reader has said that it has it. */
export async function sendToReader(file: ReaderFile): Promise<void> {
  const module = native();
  if (!module) throw new ReaderConnectionError('unsupported');
  const { host, uri, name, type, onProgress, signal } = file;
  if (signal?.aborted) throw new ReaderConnectionError('canceled');
  const id = newId();
  const progress = module.addListener('onProgress', (event) => {
    if (event.id === id) onProgress?.(event.sent);
  });
  const cancel = () => module.cancel(id);
  signal?.addEventListener('abort', cancel);
  try {
    await module.upload(id, host, uri, name, readerFileTypes[type]);
  } catch (error) {
    throw connectionError(error);
  } finally {
    signal?.removeEventListener('abort', cancel);
    progress.remove();
  }
}
