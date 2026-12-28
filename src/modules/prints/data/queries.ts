import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { and, desc, eq, inArray, isNotNull, isNull, notInArray, or } from 'drizzle-orm';

import { getDb } from '@/lib/db/client';
import { logAppError } from '@/lib/error-log';
import { IppFormatError } from '@/lib/ipp/message';
import {
  canReachPrinters,
  findPrinters,
  type PrinterAddress,
  PrinterConnectionError,
} from '@/lib/local-printer';
import { newId } from '@/utils/ids';

import {
  deletePictures,
  keepPicture,
  keptPictures,
  pageOf,
  printsWithFiles,
  sharePicture,
} from './picture-files';
import { ask } from './printer-client';
import { type JobStatus, type PaperId, printsJobs, printsPrinters } from './schema';
import { renderSheet, type SheetFiles } from './sheet-files';
import { layoutOf } from '../domain/arrange';
import {
  NotSelphyError,
  PictureGoneError,
  PrinterNotReadyError,
  PrinterRefusedError,
} from '../domain/errors';
import { overdue } from '../domain/kept';
import {
  cancelRequest,
  identityRequest,
  jobRequest,
  type PrinterStatus,
  printRequest,
  readIdentity,
  readJobNumber,
  readJobProgress,
  readPrinterStatus,
  statusRequest,
} from '../domain/selphy';
import type { Sheet } from '../domain/sheet';

export type Printer = typeof printsPrinters.$inferSelect;
export type PrintJob = typeof printsJobs.$inferSelect;
/** A print with where its picture is; null once that is gone. */
export type ListedPrint = PrintJob & { picture: string | null };

// Hierarchical key factory — every key for this module comes from here (07 §1).
export const printsKeys = {
  all: ['prints'] as const,
  printers: () => [...printsKeys.all, 'printers'] as const,
  status: (printerId: string) => [...printsKeys.all, 'status', printerId] as const,
  nearby: () => [...printsKeys.all, 'nearby'] as const,
  jobs: () => [...printsKeys.all, 'jobs'] as const,
  list: (archived: boolean) => [...printsKeys.jobs(), 'list', archived] as const,
  job: (id: string) => [...printsKeys.jobs(), 'one', id] as const,
  open: () => [...printsKeys.all, 'open'] as const,
};

/** The saved printers, the one used last first. */
export const printersQuery = () =>
  queryOptions({
    queryKey: printsKeys.printers(),
    queryFn: async (): Promise<Printer[]> =>
      getDb()
        .select()
        .from(printsPrinters)
        .orderBy(desc(printsPrinters.lastUsedAt), desc(printsPrinters.createdAt))
        .all(),
  });

export function usePrinters() {
  return useQuery(printersQuery());
}

/** The list, or what was put away from it; newest first. */
export const printJobsQuery = (archived: boolean) =>
  queryOptions({
    queryKey: printsKeys.list(archived),
    queryFn: async (): Promise<ListedPrint[]> => {
      const pictures = keptPictures();
      return getDb()
        .select()
        .from(printsJobs)
        .where(archived ? isNotNull(printsJobs.archivedAt) : isNull(printsJobs.archivedAt))
        .orderBy(desc(printsJobs.createdAt))
        .all()
        .map((job) => ({ ...job, picture: pictures.get(job.id) ?? null }));
    },
  });

export function usePrintJobs() {
  return useQuery(printJobsQuery(false));
}

export function useArchivedPrints() {
  return useQuery(printJobsQuery(true));
}

export type PrintDetails = ListedPrint & {
  /** Null when the printer was removed since. */
  printer: Printer | null;
};

export const printQuery = (id: string) =>
  queryOptions({
    queryKey: printsKeys.job(id),
    queryFn: async (): Promise<PrintDetails | null> => {
      const job = getDb().select().from(printsJobs).where(eq(printsJobs.id, id)).get();
      if (!job) return null;
      const printer = job.printerId ? (printerById(job.printerId) ?? null) : null;
      return { ...job, picture: keptPictures().get(id) ?? null, printer };
    },
  });

/** One print; null when it was deleted. */
export function usePrint(id: string) {
  return useQuery(printQuery(id));
}

/** Being off or on another Wi-Fi is an ordinary state of a printer, not an error. */
export type LiveStatus = PrinterStatus | { state: 'unreachable'; problem: null; paper: null };

const unreachable: LiveStatus = { state: 'unreachable', problem: null, paper: null };

/** A connection that failed, in either way, or something that does not speak IPP. */
const isConnectionTrouble = (error: unknown) =>
  error instanceof PrinterConnectionError || error instanceof IppFormatError;

const printerById = (id: string): Printer | undefined =>
  getDb().select().from(printsPrinters).where(eq(printsPrinters.id, id)).get();

const STATUS_EVERY_MS = 10_000;

export const printerStatusQuery = (printerId: string) =>
  queryOptions({
    queryKey: printsKeys.status(printerId),
    queryFn: async (): Promise<LiveStatus> => {
      const printer = printerById(printerId);
      if (!printer) return unreachable;
      try {
        return readPrinterStatus(await ask(printer, statusRequest));
      } catch (error) {
        if (isConnectionTrouble(error)) return unreachable;
        throw error;
      }
    },
    staleTime: 0,
    refetchInterval: STATUS_EVERY_MS,
  });

/** What the printer says about itself right now, asked again every few seconds. */
export function usePrinterStatus(printerId: string | undefined) {
  return useQuery({
    ...printerStatusQuery(printerId ?? ''),
    enabled: printerId !== undefined && canReachPrinters(),
  });
}

/** SELPHY printers on this Wi-Fi. Reading it again searches again. */
const nearbyPrintersQuery = () =>
  queryOptions({
    queryKey: printsKeys.nearby(),
    queryFn: async () => (await findPrinters()).filter(({ name }) => /selphy/i.test(name)),
    staleTime: 0,
    gcTime: 0,
  });

export function useNearbyPrinters() {
  return useQuery({ ...nearbyPrintersQuery(), enabled: canReachPrinters() });
}

/**
 * Asks who is at the address and keeps it if it is a CP1500. A printer already saved only gets its
 * new address: routers hand out another one now and then.
 */
export function useSavePrinter() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (address: PrinterAddress): Promise<string> => {
      const identity = readIdentity(await ask(address, identityRequest));
      if (!identity) throw new NotSelphyError();
      const now = new Date().toISOString();
      const { host, port } = address;
      const same = identity.uuid
        ? or(eq(printsPrinters.uuid, identity.uuid), eq(printsPrinters.host, host))
        : eq(printsPrinters.host, host);
      const db = getDb();
      const known = db.select().from(printsPrinters).where(same).all();
      const mine = known.find(({ uuid }) => uuid === identity.uuid) ?? known[0];
      const row = { ...identity, host, port, lastUsedAt: now };
      if (mine) {
        db.update(printsPrinters).set(row).where(eq(printsPrinters.id, mine.id)).run();
        return mine.id;
      }
      const id = newId();
      db.insert(printsPrinters)
        .values({ id, ...row, createdAt: now })
        .run();
      return id;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: printsKeys.all }),
  });
}

export type PrintOrderInput = {
  printer: Printer;
  sheet: Sheet;
  files: SheetFiles;
  copies: number;
};

export type PrintAgainInput = { job: PrintJob; printer: Printer; copies: number };

/** Prints being sent right now: a row that says so without being here was cut off. */
const sendingNow = new Set<string>();

const endJob = (id: string, status: JobStatus, problem: string | null = null) =>
  getDb()
    .update(printsJobs)
    .set({ status, problem, finishedAt: new Date().toISOString() })
    .where(eq(printsJobs.id, id))
    .run();

/** Refuses before a sheet is used: a problem, another job, or other paper than the crop is for. */
function checkReady(status: PrinterStatus, paper: PaperId): void {
  if (status.problem) {
    throw new PrinterNotReadyError({ kind: 'problem', problem: status.problem });
  }
  if (status.state !== 'ready') throw new PrinterNotReadyError({ kind: 'busy' });
  if (status.paper !== null && status.paper !== paper) {
    throw new PrinterNotReadyError({ kind: 'paper' });
  }
}

type PageOrder = {
  printer: Printer;
  /** The page as the printer gets it. */
  page: Uint8Array;
  copies: number;
} & Pick<PrintJob, 'paper' | 'finish' | 'photos' | 'sideways'>;

/** For the list, and to print it again. A phone without room for it still prints. */
async function keep(id: string, { page, paper, finish, sideways }: PageOrder): Promise<void> {
  try {
    await keepPicture(id, page, { paper, finish, sideways });
  } catch (error) {
    logAppError('prints-picture', error);
  }
}

async function send(order: PageOrder): Promise<JobStatus> {
  const { printer, page, copies, paper, finish, photos, sideways } = order;
  const db = getDb();
  const id = newId();
  const createdAt = new Date().toISOString();
  sendingNow.add(id);
  db.insert(printsJobs)
    .values({
      id,
      printerId: printer.id,
      paper,
      copies,
      photos,
      finish,
      sideways,
      status: 'sending',
      createdAt,
    })
    .run();
  try {
    await keep(id, order);
    const answer = await ask(printer, (uri) =>
      printRequest(uri, { id, paper, copies, finish, photo: page }),
    );
    db.update(printsJobs)
      .set({ status: 'printing', printerJobId: readJobNumber(answer) })
      .where(eq(printsJobs.id, id))
      .run();
    db.update(printsPrinters)
      .set({ lastUsedAt: createdAt })
      .where(eq(printsPrinters.id, printer.id))
      .run();
    return 'printing';
  } catch (error) {
    const nothingSent =
      error instanceof PrinterRefusedError ||
      (error instanceof PrinterConnectionError && error.kind !== 'no-answer');
    if (nothingSent) {
      db.delete(printsJobs).where(eq(printsJobs.id, id)).run();
      deletePictures([id]);
      throw error;
    }
    // The photo may have arrived: only the user can see whether it prints. Never sent again.
    endJob(id, 'unknown');
    return 'unknown';
  } finally {
    sendingNow.delete(id);
  }
}

async function print({ printer, sheet, files, copies }: PrintOrderInput): Promise<JobStatus> {
  const { paper, finish, sideways } = sheet;
  checkReady(readPrinterStatus(await ask(printer, statusRequest)), paper);
  const page = await renderSheet(sheet, files);
  const photos = new Set(layoutOf(sheet).slots.map(({ photo }) => photo)).size;
  return send({ printer, page, copies, paper, finish, photos, sideways });
}

async function printAgain({ job, printer, copies }: PrintAgainInput): Promise<JobStatus> {
  const page = await pageOf(job.id);
  if (!page) throw new PictureGoneError();
  checkReady(readPrinterStatus(await ask(printer, statusRequest)), job.paper);
  const { paper, finish, photos, sideways } = job;
  return send({ printer, page, copies, paper, finish, photos, sideways });
}

/** Sends one print. An error means that nothing was printed. */
export function usePrintPhoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: print,
    onSettled: () => queryClient.invalidateQueries({ queryKey: printsKeys.all }),
  });
}

/** The same page once more, as a print of its own. An error means that nothing was printed. */
export function usePrintAgain() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: printAgain,
    onSettled: () => queryClient.invalidateQueries({ queryKey: printsKeys.all }),
  });
}

/** After this long without news a print counts as unknown: 18 copies take about 20 minutes. */
const GIVE_UP_MS = 45 * 60_000;

/** `job-id` names no job: finished long ago, or the printer was switched off since. */
const NOT_FOUND = 0x0406;

/** What became of one print, or null while there is no news. */
async function newsOf(job: PrintJob, now: number): Promise<[JobStatus, string | null] | null> {
  if (job.status === 'sending') return sendingNow.has(job.id) ? null : ['unknown', null];
  const printer = job.printerId ? printerById(job.printerId) : undefined;
  const { printerJobId } = job;
  if (!printer || printerJobId === null) return ['unknown', null];
  try {
    const answer = await ask(printer, (uri) => jobRequest(uri, printerJobId));
    const status = readJobProgress(answer, job.id);
    if (status !== 'failed') return status === 'printing' ? null : [status, null];
    return [status, readPrinterStatus(await ask(printer, statusRequest)).problem];
  } catch (error) {
    if (error instanceof PrinterRefusedError) {
      return error.status === NOT_FOUND ? ['unknown', null] : null;
    }
    if (!isConnectionTrouble(error)) throw error;
    return now - Date.parse(job.createdAt) > GIVE_UP_MS ? ['unknown', null] : null;
  }
}

/** Asks about every print that has not ended, and returns how many are still going. */
async function followPrints(queryClient: QueryClient): Promise<number> {
  const open = getDb()
    .select()
    .from(printsJobs)
    .where(inArray(printsJobs.status, ['sending', 'printing']))
    .all();
  let ended = 0;
  for (const job of open) {
    const news = await newsOf(job, Date.now());
    if (!news) continue;
    endJob(job.id, ...news);
    ended += 1;
  }
  if (ended > 0) await queryClient.invalidateQueries({ queryKey: printsKeys.jobs() });
  return open.length - ended;
}

const FOLLOW_EVERY_MS = 3_000;

const followPrintsQuery = () =>
  queryOptions({
    queryKey: printsKeys.open(),
    queryFn: ({ client }) => followPrints(client),
    staleTime: 0,
    refetchInterval: FOLLOW_EVERY_MS,
  });

/** Keeps the prints that are still going up to date while a screen that shows them is open. */
export function useFollowPrints(going: boolean) {
  return useQuery({ ...followPrintsQuery(), enabled: going && canReachPrinters() });
}

/** Asks the printer to stop. Following the print then shows whether it did. */
export function useCancelPrint() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ printerId, printerJobId }: PrintJob): Promise<void> => {
      const printer = printerId ? printerById(printerId) : undefined;
      if (!printer || printerJobId === null) return;
      await ask(printer, (uri) => cancelRequest(uri, printerJobId));
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: printsKeys.open() }),
  });
}

/** Deletes the pictures whose time is over, and those of deleted prints. */
export function tidyPictures(now = Date.now()): void {
  const jobs = getDb()
    .select({ id: printsJobs.id, createdAt: printsJobs.createdAt })
    .from(printsJobs)
    .all();
  deletePictures(overdue(printsWithFiles(), jobs, now));
}

/** A print that is still going stays in the list, where it is followed. */
const ended = notInArray(printsJobs.status, ['sending', 'printing']);

const useJobsRefresh = () => {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: printsKeys.jobs() });
};

/** Puts prints away from the list, or back into it. */
export function useArchivePrints() {
  return useMutation({
    mutationFn: async ({ ids, archived }: { ids: string[]; archived: boolean }): Promise<void> => {
      getDb()
        .update(printsJobs)
        .set({ archivedAt: archived ? new Date().toISOString() : null })
        .where(and(inArray(printsJobs.id, ids), ended))
        .run();
    },
    onSettled: useJobsRefresh(),
  });
}

/** Longer than Undo is on screen. After that the pictures of deleted prints go too. */
const UNDO_MS = 60_000;

/** Deletes prints and gives them back, for Undo. */
export function useDeletePrints() {
  return useMutation({
    mutationFn: async (ids: string[]): Promise<PrintJob[]> => {
      const deleted = getDb()
        .delete(printsJobs)
        .where(and(inArray(printsJobs.id, ids), ended))
        .returning()
        .all();
      setTimeout(() => {
        try {
          tidyPictures();
        } catch (error) {
          logAppError('prints-tidy', error);
        }
      }, UNDO_MS);
      return deleted;
    },
    onSettled: useJobsRefresh(),
  });
}

export function useUndeletePrints() {
  return useMutation({
    mutationFn: async (jobs: PrintJob[]): Promise<void> => {
      if (jobs.length > 0) getDb().insert(printsJobs).values(jobs).run();
    },
    onSettled: useJobsRefresh(),
  });
}

/** The user looked at the printer: only they can tell how a print without an answer ended. */
export function useSettlePrint() {
  return useMutation({
    mutationFn: async ({ id, printed }: { id: string; printed: boolean }): Promise<void> => {
      getDb()
        .update(printsJobs)
        .set({ status: printed ? 'completed' : 'failed' })
        .where(and(eq(printsJobs.id, id), eq(printsJobs.status, 'unknown')))
        .run();
    },
    onSettled: useJobsRefresh(),
  });
}

/** Hands the picture of a print to another app. */
export function useSharePrint() {
  return useMutation({ mutationFn: sharePicture });
}
