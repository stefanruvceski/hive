import { PrinterConnectionError } from '@/lib/local-printer';

import type { PrinterProblem } from './selphy';
import type { PaperId } from '../data/schema';

/** The printer said no, with an IPP status. Nothing was printed. */
export class PrinterRefusedError extends Error {
  constructor(public readonly status: number) {
    super(`The printer refused (0x${status.toString(16).padStart(4, '0')})`);
    this.name = 'PrinterRefusedError';
  }
}

/** Asked before anything is sent, so no paper is used. */
export class PrinterNotReadyError extends Error {
  constructor(
    public readonly reason:
      { kind: 'problem'; problem: PrinterProblem } | { kind: 'busy' } | { kind: 'paper' },
  ) {
    super(`The printer is not ready: ${reason.kind}`);
    this.name = 'PrinterNotReadyError';
  }
}

/** Something answered at that address, but it is not a SELPHY CP1500. */
export class NotSelphyError extends Error {
  constructor() {
    super('Not a SELPHY CP1500');
    this.name = 'NotSelphyError';
  }
}

/** The page of a print is no longer on the phone, so it cannot be sent again. */
export class PictureGoneError extends Error {
  constructor() {
    super('The picture is gone');
    this.name = 'PictureGoneError';
  }
}

export const problemText = {
  'paper-jam': 'Paper is jammed. Switch the printer off and on, then take the paper out.',
  'no-paper': 'No paper. Fill the paper cassette.',
  'no-cassette': 'The paper cassette is missing.',
  'no-ribbon': 'The ink ribbon is used up or missing.',
  'cover-open': 'A cover on the printer is open.',
  other: 'The printer needs attention. Look at its screen.',
} satisfies Record<PrinterProblem, string>;

/** A stored reason; an unknown one (from a newer Hive) reads as the general one. */
export const storedProblemText = (problem: string): string =>
  Object.hasOwn(problemText, problem) ? problemText[problem as PrinterProblem] : problemText.other;

const unreachableText =
  'The printer does not answer. Check that it is on and on the same Wi-Fi as this phone.';

/** What to tell the user when something they asked of the printer did not happen. */
export function printerErrorText(error: unknown, chosen?: PaperId): string {
  if (error instanceof PrinterNotReadyError) {
    if (error.reason.kind === 'problem') return problemText[error.reason.problem];
    if (error.reason.kind === 'busy') return 'The printer is busy. Wait for it to finish.';
    return chosen
      ? 'The printer has another paper loaded. Change the paper here or in the printer.'
      : 'The printer has another paper loaded.';
  }
  if (error instanceof PictureGoneError) {
    return 'The picture of this print is no longer on this phone.';
  }
  if (error instanceof NotSelphyError) return 'This is not a SELPHY CP1500.';
  if (error instanceof PrinterRefusedError) {
    return 'The printer did not take the photo. Nothing was printed; try again.';
  }
  if (error instanceof PrinterConnectionError) {
    if (error.kind === 'address') return 'Type an address on your Wi-Fi, like 192.168.1.20.';
    if (error.kind === 'unsupported') return 'Printing works only on Android for now.';
    return unreachableText;
  }
  return 'Something went wrong. Nothing was printed; try again.';
}
