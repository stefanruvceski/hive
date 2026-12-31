// Whole files over the internet, straight between the phone's storage and the server: nothing passes
// through JavaScript, so a large book costs no memory. https only, like `api.ts`; the caller wraps
// these in a mutation and words the failure.
import { type Directory, File, UploadType } from 'expo-file-system';

import { ApiError, BlockedUrlError } from '@/lib/api';

function secure(url: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BlockedUrlError();
  }
  if (parsed.protocol !== 'https:') throw new BlockedUrlError();
  return parsed;
}

export type FileUpload = {
  headers: Record<string, string>;
  mimeType: string;
  /** 0 to 1. */
  onProgress?: (sent: number) => void;
  signal?: AbortSignal;
};

/** PUTs a file as it is. The error never carries the headers or the server's text. */
export async function uploadFile(url: string, file: File, options: FileUpload): Promise<void> {
  const { host } = secure(url);
  const { headers, mimeType, onProgress, signal } = options;
  const { status } = await file.upload(url, {
    httpMethod: 'PUT',
    uploadType: UploadType.BINARY_CONTENT,
    // The body's type is part of what the server checks: said once, in the headers.
    headers: { ...headers, 'Content-Type': mimeType },
    mimeType,
    // Stopped with the app, so an upload never goes on where nobody can see it.
    sessionType: 'foreground',
    onProgress: ({ bytesSent, totalBytes }) => {
      if (totalBytes > 0) onProgress?.(Math.min(1, bytesSent / totalBytes));
    },
    signal,
  });
  if (status < 200 || status >= 300) throw new ApiError(status, `PUT ${host} failed`);
}

/** The answer is larger than the caller allows, so the download was stopped. */
export class TooLargeError extends Error {
  constructor() {
    super('The file is too large');
    this.name = 'TooLargeError';
  }
}

export type FileDownload = {
  headers?: Record<string, string>;
  maxBytes: number;
  /** 0 to 1; not called when the server does not say how much there is. */
  onProgress?: (received: number) => void;
  signal?: AbortSignal;
};

/** Saves what an address answers with as `destination`, and leaves nothing behind when it fails. */
export async function downloadFile(
  url: string,
  destination: File | Directory,
  options: FileDownload,
): Promise<File> {
  secure(url);
  const { headers, maxBytes, onProgress, signal } = options;
  const stop = new AbortController();
  const abort = () => stop.abort();
  if (signal?.aborted) abort();
  signal?.addEventListener('abort', abort);
  let tooLarge = false;
  try {
    return await File.downloadFileAsync(url, destination, {
      headers,
      idempotent: true,
      signal: stop.signal,
      onProgress: ({ bytesWritten, totalBytes }) => {
        if (bytesWritten > maxBytes || totalBytes > maxBytes) {
          tooLarge = true;
          abort();
        } else if (totalBytes > 0) {
          onProgress?.(Math.min(1, bytesWritten / totalBytes));
        }
      },
    });
  } catch (error) {
    if (tooLarge) throw new TooLargeError();
    throw error;
  } finally {
    signal?.removeEventListener('abort', abort);
  }
}
