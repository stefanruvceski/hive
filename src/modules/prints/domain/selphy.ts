// What Hive says to a Canon SELPHY CP1500 and how it reads the answers. Pure: bytes in, bytes out.
// Checked against a real CP1500 (firmware 1.0.6.0) on 2026-12-27.

import {
  charset,
  collection,
  encodeRequest,
  integer,
  type IppAttribute,
  type IppAttributes,
  type IppOperation,
  keyword,
  language,
  mimeType,
  nameText,
  uri,
} from '@/lib/ipp/message';

import { pageMargins, paperOfMedia } from './papers';
import type { Finish, JobStatus, PaperId } from '../data/schema';

export type PrinterProblem =
  'paper-jam' | 'no-paper' | 'no-cassette' | 'no-ribbon' | 'cover-open' | 'other';

export type PrinterStatus = {
  state: 'ready' | 'printing' | 'stopped';
  problem: PrinterProblem | null;
  /** Null: a paper Hive does not know, or none. */
  paper: PaperId | null;
};

/** Standard reasons (RFC 8011 §5.4.12), without the -error at the end. */
const problems: Readonly<Record<string, PrinterProblem>> = {
  'media-jam': 'paper-jam',
  'media-empty': 'no-paper',
  'media-needed': 'no-paper',
  'input-tray-missing': 'no-cassette',
  'marker-supply-empty': 'no-ribbon',
  'marker-supply-missing': 'no-ribbon',
  'cover-open': 'cover-open',
};

/** Warnings and reports (the ribbon runs low) do not stop a print, so they are no problem. */
function readProblem(attributes: IppAttributes, stopped: boolean): PrinterProblem | null {
  for (const reason of attributes['printer-state-reasons'] ?? []) {
    const known = typeof reason === 'string' && problems[reason.replace(/-error$/, '')];
    if (known) return known;
  }
  return stopped ? 'other' : null;
}

const printerStates: Readonly<Record<number, PrinterStatus['state']>> = {
  3: 'ready',
  4: 'printing',
  5: 'stopped',
};

export function readPrinterStatus(attributes: IppAttributes): PrinterStatus {
  const code = attributes['printer-state']?.[0];
  const state = (typeof code === 'number' ? printerStates[code] : undefined) ?? 'stopped';
  const problem = readProblem(attributes, state === 'stopped');
  return { state, problem, paper: paperOfMedia(attributes['media-ready']?.[0]) };
}

/** A stopped job (6) goes on once the user puts paper in, so it still counts as printing. */
const jobStates: Readonly<Record<number, JobStatus>> = {
  3: 'printing',
  4: 'printing',
  5: 'printing',
  6: 'printing',
  7: 'canceled',
  8: 'failed',
  9: 'completed',
};

/**
 * How job `id` stands. A failed job only says "aborted by system": the reason is in the printer's
 * status. The printer counts its jobs from 1 again after it is switched off, so an answer about a
 * job with another name says nothing about this one.
 */
export function readJobProgress(attributes: IppAttributes, id: string): JobStatus {
  if (attributes['job-name']?.[0] !== id) return 'unknown';
  const code = attributes['job-state']?.[0];
  return (typeof code === 'number' ? jobStates[code] : undefined) ?? 'unknown';
}

export type FoundJob = { number: number | null; status: JobStatus };

/** The print `id` in the printer's list of jobs, by the name Hive gave it; null when it is not there. */
export function findJob(jobs: readonly IppAttributes[], id: string): FoundJob | null {
  const job = jobs.find((attributes) => attributes['job-name']?.[0] === id);
  return job ? { number: readJobNumber(job), status: readJobProgress(job, id) } : null;
}

export type PrinterIdentity = { name: string; uuid: string | null };

/** Null: this is a printer, but not a SELPHY CP1500. */
export function readIdentity(attributes: IppAttributes): PrinterIdentity | null {
  const text = (name: string) => {
    const value = attributes[name]?.[0];
    return typeof value === 'string' && value !== '' ? value : null;
  };
  if (!text('printer-make-and-model')?.includes('CP1500')) return null;
  return { name: text('printer-info') ?? 'SELPHY CP1500', uuid: text('printer-uuid') };
}

export function readJobNumber(attributes: IppAttributes): number | null {
  const value = attributes['job-id']?.[0];
  return typeof value === 'number' ? value : null;
}

/** Each connection carries one request, so its number never has to differ. */
const REQUEST_ID = 1;

const request = (
  operation: IppOperation,
  printerUri: string,
  more: readonly IppAttribute[],
  job?: { jobAttributes: readonly IppAttribute[]; document: Uint8Array },
) =>
  encodeRequest({
    operation,
    requestId: REQUEST_ID,
    // The standard fixes the order of the first three, and the job's number right after them.
    operationAttributes: [
      charset('attributes-charset', 'utf-8'),
      language('attributes-natural-language', 'en'),
      uri('printer-uri', printerUri),
      ...more,
    ],
    ...job,
  });

export const statusRequest = (printerUri: string) =>
  request('get-printer-attributes', printerUri, [
    keyword('requested-attributes', 'printer-state', 'printer-state-reasons', 'media-ready'),
  ]);

export const identityRequest = (printerUri: string) =>
  request('get-printer-attributes', printerUri, [
    keyword('requested-attributes', 'printer-make-and-model', 'printer-info', 'printer-uuid'),
  ]);

const user = nameText('requesting-user-name', 'Hive');

export type PrintOrder = {
  /** The job's name: how Hive knows it again. */
  id: string;
  paper: PaperId;
  copies: number;
  finish: Finish;
  /** A JPEG, already cropped. */
  photo: Uint8Array;
};

export const printRequest = (
  printerUri: string,
  { id, paper, copies, finish, photo }: PrintOrder,
) => {
  const { x, y } = pageMargins(paper, finish);
  return request(
    'print-job',
    printerUri,
    [user, nameText('job-name', id), mimeType('document-format', 'image/jpeg')],
    {
      jobAttributes: [
        integer('copies', copies),
        collection('media-col', [
          integer('media-top-margin', y),
          integer('media-bottom-margin', y),
          integer('media-left-margin', x),
          integer('media-right-margin', x),
        ]),
      ],
      document: photo,
    },
  );
};

export const jobRequest = (printerUri: string, jobId: number) =>
  request('get-job-attributes', printerUri, [integer('job-id', jobId), user]);

/** The printer's own list: what it still has to do, or what it is done with. */
export const jobsRequest = (printerUri: string, which: 'not-completed' | 'completed') =>
  request('get-jobs', printerUri, [
    user,
    keyword('requested-attributes', 'job-id', 'job-name', 'job-state'),
    keyword('which-jobs', which),
  ]);

export const cancelRequest = (printerUri: string, jobId: number) =>
  request('cancel-job', printerUri, [integer('job-id', jobId), user]);
