import { env } from '@/lib/env';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** `api()` was called but no `EXPO_PUBLIC_API_URL` is configured for this bundle. */
export class ApiNotConfiguredError extends Error {
  constructor() {
    super('No API URL is configured (EXPO_PUBLIC_API_URL)');
    this.name = 'ApiNotConfiguredError';
  }
}

/** Whether remote calls can be made. Gate remote-only UI and queries on it. */
export function isApiConfigured(): boolean {
  return env.apiUrl !== undefined;
}

const DEFAULT_TIMEOUT_MS = 15_000;

const KB = 1024;
/** The most a public answer may be: a receipt from the tax office is well under this. */
const DEFAULT_MAX_BYTES = 2 * KB * KB;
/** Tighter limits for hosts whose answers are known to be small (the NBS rate lists). */
const MAX_BYTES_BY_HOST: Readonly<Record<string, number>> = {
  'kurs.resenje.org': 512 * KB,
  'www.nbs.rs': KB * KB,
};

/** A public URL refused before any request: not http(s), or not parseable. */
export class BlockedUrlError extends Error {
  constructor() {
    super('Only https URLs can be fetched');
    this.name = 'BlockedUrlError';
  }
}

/** `url` without its query and fragment, for messages: a receipt link's `vl` is personal data. */
function describe(url: URL) {
  return `${url.origin}${url.pathname}`;
}

/** The URL to fetch: https as given, http upgraded to https, anything else refused. */
function secureUrl(url: string): { href: string; parsed: URL } {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new BlockedUrlError();
  }
  if (parsed.protocol === 'https:') return { href: url, parsed };
  if (parsed.protocol !== 'http:') throw new BlockedUrlError();
  parsed.protocol = 'https:';
  return { href: parsed.toString(), parsed };
}

/**
 * Refuses an answer that came from another host (a redirect) or is larger than the host's limit.
 * Mocked responses without `url` or headers pass.
 */
function checkResponse(response: Response, parsed: URL) {
  const label = `GET ${describe(parsed)}`;
  if (response.url) {
    let final: URL;
    try {
      final = new URL(response.url);
    } catch {
      // An answer whose own address can't be read can't be shown to come from the asked host.
      throw new ApiError(0, `${label} answered from an unreadable address`);
    }
    if (final.protocol !== 'https:' || final.host !== parsed.host) {
      throw new ApiError(0, `${label} was redirected away`);
    }
  }
  const length = Number(response.headers?.get?.('content-length') ?? NaN);
  if (Number.isFinite(length) && length > maxBytesFor(parsed)) {
    throw new ApiError(0, `${label} answered too much`);
  }
}

const maxBytesFor = (parsed: URL) => MAX_BYTES_BY_HOST[parsed.hostname] ?? DEFAULT_MAX_BYTES;

/** Minimal typed JSON client. Wrap in TanStack Query hooks — never call directly from components. */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (env.apiUrl === undefined) throw new ApiNotConfiguredError();

  const response = await fetch(`${env.apiUrl}${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    throw new ApiError(response.status, `${init?.method ?? 'GET'} ${path} failed`);
  }

  return (await response.json()) as T;
}

/** The body of a GET, refused when it is not https, comes from another host or is too large. */
async function publicBody(url: string, timeoutMs: number): Promise<string> {
  const { href, parsed } = secureUrl(url);
  const response = await fetch(href, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) throw new ApiError(response.status, `GET ${describe(parsed)} failed`);
  checkResponse(response, parsed);
  const text = await response.text();
  // A server without Content-Length: every character is at least one byte.
  if (text.length > maxBytesFor(parsed)) {
    throw new ApiError(0, `GET ${describe(parsed)} answered too much`);
  }
  return text;
}

/**
 * GET JSON from a public, keyless third-party URL (never one that needs a secret: nothing in the
 * bundle is secret). Wrap in a query hook like `api()`. https only (http is upgraded); a redirect
 * to another host, an answer over the host's size limit or one that is not JSON is an `ApiError`
 * with status 0, and messages never carry the query string.
 */
export async function publicJson<T>(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<T> {
  const text = await publicBody(url, timeoutMs);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(0, `GET ${describe(secureUrl(url).parsed)} did not answer with JSON`);
  }
}

/**
 * GET a public, keyless third-party URL as text (a server that answers JSON when asked, else an
 * HTML page). Same rules as `publicJson`; wrap in a data function and classify the failures.
 * It asks for JSON on purpose: the fiscal server answers a receipt as JSON when asked, and an
 * HTML-only server (NBS) ignores the header and sends its page anyway.
 */
export function publicText(url: string, timeoutMs = DEFAULT_TIMEOUT_MS): Promise<string> {
  return publicBody(url, timeoutMs);
}
