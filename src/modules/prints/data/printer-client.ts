// One question to the printer, one answer. The only place in Prints that talks to it.
import { decodeResponse, type IppAttributes, type IppResponse } from '@/lib/ipp/message';
import { askPrinter, type PrinterAddress } from '@/lib/local-printer';

import { PrinterRefusedError } from '../domain/errors';

const uriOf = ({ host, port }: PrinterAddress) => `ipp://${host}:${port}/ipp/print`;

/** From here on an IPP status means no. */
const FIRST_ERROR = 0x0100;

type Request = (printerUri: string) => Uint8Array;

let last: Promise<unknown> = Promise.resolve();

/**
 * Asks in turn: a small printer serves one connection, and the state is read every few seconds while
 * a photo may be on its way.
 */
function askInTurn(printer: PrinterAddress, request: Request): Promise<IppResponse> {
  const answer = last.then(async () => {
    const response = decodeResponse(await askPrinter(printer, request(uriOf(printer))));
    if (response.status >= FIRST_ERROR) throw new PrinterRefusedError(response.status);
    return response;
  });
  // The next question waits for this one, whether or not it went well.
  last = answer.catch(() => undefined);
  return answer;
}

/** A question about the printer or about one job. */
export const ask = async (printer: PrinterAddress, request: Request): Promise<IppAttributes> =>
  (await askInTurn(printer, request)).attributes;

/** A question with a list of jobs for an answer. */
export const askJobs = async (
  printer: PrinterAddress,
  request: Request,
): Promise<IppAttributes[]> => (await askInTurn(printer, request)).jobs;
