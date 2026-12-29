import {
  type QueryClient,
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { and, desc, eq, inArray, isNotNull, isNull, ne, notInArray, or } from 'drizzle-orm';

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
import { ask, askJobs } from './printer-client';
import { type Doubt, type JobStatus, type PaperId, printsJobs, printsPrinters } from './schema';
import { renderSheet, type SheetFiles } from './sheet-files';
import { layoutOf } from '../domain/arrange';
import {
  NotSelphyError,
  PictureGoneError,
  PrinterNotReadyError,
  PrinterRefusedError,
} from '../domain/errors';
import { isGoing } from '../domain/job-text';
import { overdue } from '../domain/kept';
import { type Outcome, recordOf } from '../domain/outcome';
import {
  cancelRequest,
  findJob,
  type FoundJob,
  identityRequest,
  jobRequest,
  jobsRequest,
  type PrinterStatus,
  printRequest,
  readIdentity,
  readJobNumber,
  readJobProgress,
  readPrinterStatus,
  statusRequest,
} from '../domain/selphy';
import type { Sheet } from '../domain/sheet';
import { longestMs } from '../domain/when';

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
  record: () => [...printsKeys.jobs(), 'record'] as const,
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

const printRecordQuery = () =>
  queryOptions({
    queryKey: printsKeys.record(),
    queryFn: async () =>
      getDb()
        .select({
          status: printsJobs.status,
          problem: printsJobs.problem,
          doubt: printsJobs.doubt,
        })
        .from(printsJobs)
        .orderBy(desc(printsJobs.createdAt))
        .all(),
    select: recordOf,
  });

/** What went wrong with the prints in the list and in the archive, counted. */
export function usePrintRecord() {
  return useQuery(printRecordQuery());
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

const goingStatuses: JobStatus[] = ['sending', 'printing'];

/** What Hive found out about a print. */
type News = { status: JobStatus } & Partial<Pick<PrintJob, 'problem' | 'doubt' | 'printerJobId'>>;

/** Only while it is going: once the user said how it ended, news that comes later changes nothing. */
const store = (id: string, news: News) =>
  getDb()
    .update(printsJobs)
    .set({ ...news, ...(isGoing(news) ? {} : { finishedAt: new Date().toISOString() }) })
    .where(and(eq(printsJobs.id, id), inArray(printsJobs.status, goingStatuses)))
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
    // The photo may have arrived. It is never sent again: the printer is asked whether it has it.
    sendingNow.delete(id);
    return lookForLost(id);
  } finally {
    sendingNow.delete(id);
  }
}

/** Never throws: an error here would tell the user that nothing was printed. */
async function lookForLost(id: string): Promise<JobStatus> {
  try {
    store(id, { status: 'printing', doubt: 'no-answer' });
    const job = getDb().select().from(printsJobs).where(eq(printsJobs.id, id)).get();
    const news = job ? await newsOf(job, Date.now()) : null;
    if (news) store(id, news);
    return news?.status ?? 'printing';
  } catch (error) {
    logAppError('prints-lost', error);
    return 'printing';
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

/** From here on the printer says that it cannot answer now, not that the question was wrong. */
const NOT_NOW = 0x0500;

/** The printer answered, but what it says is no news about the job it was asked about. */
const isNoUse = (error: unknown) =>
  error instanceof IppFormatError ||
  (error instanceof PrinterRefusedError && error.status < NOT_NOW);

const unsure = (doubt: Doubt): News => ({ status: 'unknown', doubt, problem: null });

/** A failed job does not say why: the reason is in the printer's status. */
async function endOf(printer: Printer, status: JobStatus): Promise<News> {
  const problem =
    status === 'failed' ? readPrinterStatus(await ask(printer, statusRequest)).problem : null;
  return { status, problem, doubt: null };
}

/** How the job with this number stands; `unknown` when the printer no longer has it. */
async function progressOf(printer: Printer, id: string, number: number): Promise<JobStatus> {
  try {
    return readJobProgress(await ask(printer, (uri) => jobRequest(uri, number)), id);
  } catch (error) {
    if (isNoUse(error)) return 'unknown';
    throw error;
  }
}

/** Looks for a print by its name. In this order, so one that ends in between is not missed. */
async function findByName(printer: Printer, id: string): Promise<FoundJob | null> {
  for (const which of ['not-completed', 'completed'] as const) {
    try {
      const found = findJob(await askJobs(printer, (uri) => jobsRequest(uri, which)), id);
      if (found) return found;
    } catch (error) {
      if (!isNoUse(error)) throw error;
    }
  }
  return null;
}

/** Older than any print can be, while the printer has nothing to do and nothing to complain about. */
async function isLongOver(printer: Printer, job: PrintJob, now: number): Promise<boolean> {
  if (now - Date.parse(job.createdAt) <= longestMs(job.copies)) return false;
  const { state, problem } = readPrinterStatus(await ask(printer, statusRequest));
  return state === 'ready' && problem === null;
}

/** What the printer says about a print: by its number first, then by its name. */
async function askAbout(printer: Printer, job: PrintJob, now: number): Promise<News | null> {
  let doubt: Doubt;
  if (job.printerJobId === null) {
    doubt = job.status === 'sending' ? 'closed' : (job.doubt ?? 'no-number');
  } else {
    const status = await progressOf(printer, job.id, job.printerJobId);
    if (status !== 'printing' && status !== 'unknown') return endOf(printer, status);
    if (status === 'printing' && !(await isLongOver(printer, job, now))) return null;
    doubt = status === 'printing' ? 'no-end' : 'forgotten';
  }
  const found = await findByName(printer, job.id);
  if (!found || found.status === 'unknown') return unsure(doubt);
  if (found.status !== 'printing') return endOf(printer, found.status);
  if (doubt === 'no-end') return unsure(doubt);
  return { status: 'printing', printerJobId: found.number, doubt: null };
}

/** What became of one print, or null while there is no news. */
async function newsOf(job: PrintJob, now: number): Promise<News | null> {
  if (sendingNow.has(job.id)) return null;
  const cutOff = job.status === 'sending';
  const doubt = cutOff ? 'closed' : job.doubt;
  const printer = job.printerId ? printerById(job.printerId) : undefined;
  if (!printer) return unsure(doubt ?? 'gave-up');
  try {
    return await askAbout(printer, job, now);
  } catch (error) {
    if (!isConnectionTrouble(error) && !(error instanceof PrinterRefusedError)) throw error;
    if (now - Date.parse(job.createdAt) > GIVE_UP_MS) return unsure(doubt ?? 'gave-up');
    return cutOff ? { status: 'printing', doubt: 'closed' } : null;
  }
}

/** Asks about every print that has not ended, and returns how many are still going. */
async function followPrints(queryClient: QueryClient): Promise<number> {
  const open = getDb()
    .select()
    .from(printsJobs)
    .where(inArray(printsJobs.status, goingStatuses))
    .all();
  let ended = 0;
  let changed = false;
  for (const job of open) {
    const news = await newsOf(job, Date.now());
    if (!news) continue;
    store(job.id, news);
    changed = true;
    if (!isGoing(news)) ended += 1;
  }
  if (changed) await queryClient.invalidateQueries({ queryKey: printsKeys.jobs() });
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
const ended = notInArray(printsJobs.status, goingStatuses);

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

/** What saying how a print ended changes, to put it back with Undo. */
export type BeforeSettled = Pick<
  PrintJob,
  'id' | 'status' | 'problem' | 'doubt' | 'settledAt' | 'hiveSaid'
>;

/**
 * The user says how a print ended, whatever Hive made of it: they have the paper in their hands.
 * Only one whose photo is still going out has to wait. Null when there was nothing to change.
 */
export function useSettlePrint() {
  return useMutation({
    mutationFn: async ({
      id,
      outcome,
    }: {
      id: string;
      outcome: Outcome;
    }): Promise<BeforeSettled | null> => {
      const db = getDb();
      const where = and(eq(printsJobs.id, id), ne(printsJobs.status, 'sending'));
      const job = db.select().from(printsJobs).where(where).get();
      if (!job) return null;
      const { status, problem, doubt, settledAt, hiveSaid } = job;
      // It came out and Hive never heard: that counts as not knowing, too.
      const missed = outcome.printed && isGoing(job) ? 'no-end' : null;
      db.update(printsJobs)
        .set({
          status: outcome.printed ? 'completed' : 'failed',
          problem: outcome.printed ? null : outcome.reason,
          doubt: doubt ?? missed,
          settledAt: new Date().toISOString(),
          hiveSaid: settledAt === null ? status : hiveSaid,
        })
        .where(where)
        .run();
      return { id, status, problem, doubt, settledAt, hiveSaid };
    },
    onSettled: useJobsRefresh(),
  });
}

/** Undo: as it was before the user said so. One that was still going is followed again. */
export function useUnsettlePrint() {
  return useMutation({
    mutationFn: async ({ id, ...before }: BeforeSettled): Promise<void> => {
      getDb().update(printsJobs).set(before).where(eq(printsJobs.id, id)).run();
    },
    onSettled: useJobsRefresh(),
  });
}

/** Hands the picture of a print to another app. */
export function useSharePrint() {
  return useMutation({ mutationFn: sharePicture });
}
