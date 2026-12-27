// One question to the printer, one answer. The only place in Prints that talks to it.
import { decodeResponse, type IppAttributes } from '@/lib/ipp/message';
import { askPrinter, type PrinterAddress } from '@/lib/local-printer';

import { PrinterRefusedError } from '../domain/errors';

const uriOf = ({ host, port }: PrinterAddress) => `ipp://${host}:${port}/ipp/print`;

/** From here on an IPP status means no. */
const FIRST_ERROR = 0x0100;

let last: Promise<unknown> = Promise.resolve();

/**
 * Asks in turn: a small printer serves one connection, and the state is read every few seconds while
 * a photo may be on its way.
 */
export function ask(
  printer: PrinterAddress,
  request: (printerUri: string) => Uint8Array,
): Promise<IppAttributes> {
  const answer = last.then(async () => {
    const { status, attributes } = decodeResponse(
      await askPrinter(printer, request(uriOf(printer))),
    );
    if (status >= FIRST_ERROR) throw new PrinterRefusedError(status);
    return attributes;
  });
  // The next question waits for this one, whether or not it went well.
  last = answer.catch(() => undefined);
  return answer;
}
