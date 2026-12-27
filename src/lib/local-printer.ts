// The one way to a printer on the Wi-Fi: the native module in modules/local-printer. It opens a
// connection to a private address only, so the app's own network rules (https only) stay as they
// are (docs/decisions/0008).
import { requireOptionalNativeModule } from 'expo';

export type PrinterAddress = { host: string; port: number };
export type FoundPrinter = PrinterAddress & { name: string };

type LocalPrinterModule = {
  find(timeoutMs: number): Promise<unknown>;
  post(host: string, port: number, body: Uint8Array, timeoutMs: number): Promise<Uint8Array>;
};

const native = () => requireOptionalNativeModule<LocalPrinterModule>('LocalPrinter');

/** False on iOS: the native part is written for Android only so far. */
export const canReachPrinters = (): boolean => native() !== null;

/**
 * - `unreachable`: nothing was sent, so trying again is safe.
 * - `no-answer`: the request may have arrived. Never send a print again by itself.
 * - `address`: not an address on the local network.
 * - `unsupported`: this phone's Hive has no native part for it.
 */
export type PrinterErrorKind = 'unreachable' | 'no-answer' | 'address' | 'unsupported';

/** Its message never carries the address: it ends up in the error log. */
export class PrinterConnectionError extends Error {
  constructor(public readonly kind: PrinterErrorKind) {
    super(`Printer connection: ${kind}`);
    this.name = 'PrinterConnectionError';
  }
}

const kinds: Readonly<Record<string, PrinterErrorKind>> = {
  ERR_PRINTER_UNREACHABLE: 'unreachable',
  ERR_PRINTER_ADDRESS: 'address',
};

/** An error nobody expected counts as `no-answer`: the careful reading for a print. */
function connectionError(error: unknown): PrinterConnectionError {
  const code = error instanceof Error && 'code' in error ? error.code : undefined;
  return new PrinterConnectionError((typeof code === 'string' && kinds[code]) || 'no-answer');
}

const SEARCH_MS = 6_000;
const ANSWER_MS = 60_000;

const isFound = (value: unknown): value is FoundPrinter =>
  typeof value === 'object' &&
  value !== null &&
  'name' in value &&
  typeof value.name === 'string' &&
  'host' in value &&
  typeof value.host === 'string' &&
  'port' in value &&
  typeof value.port === 'number';

/** Every printer that says it is there within a few seconds. */
export async function findPrinters(): Promise<FoundPrinter[]> {
  const module = native();
  if (!module) throw new PrinterConnectionError('unsupported');
  const found = await module.find(SEARCH_MS);
  return Array.isArray(found) ? found.filter(isFound) : [];
}

/** Sends one IPP request and gives back the answer's bytes. */
export async function askPrinter(
  { host, port }: PrinterAddress,
  request: Uint8Array,
): Promise<Uint8Array> {
  const module = native();
  if (!module) throw new PrinterConnectionError('unsupported');
  try {
    return await module.post(host, port, request, ANSWER_MS);
  } catch (error) {
    throw connectionError(error);
  }
}
