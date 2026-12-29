import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { charset, decodeResponse, encodeRequest, integer, nameText } from '@/lib/ipp/message';
import { cp1500PrinterAnswer } from '@/lib/ipp/testing/cp1500-answer';
import { askPrinter, findPrinters, PrinterConnectionError } from '@/lib/local-printer';

import {
  deletePictures,
  keepPicture,
  keptPictures,
  pageOf,
  printsWithFiles,
} from './picture-files';
import {
  type PrintOrderInput,
  tidyPictures,
  useArchivedPrints,
  useArchivePrints,
  useCancelPrint,
  useDeletePrints,
  useFollowPrints,
  useNearbyPrinters,
  usePrint,
  usePrintAgain,
  usePrinters,
  usePrinterStatus,
  usePrintJobs,
  usePrintPhoto,
  usePrintRecord,
  useSavePrinter,
  useSettlePrint,
  useUndeletePrints,
  useUnsettlePrint,
} from './queries';
import { printsJobs, printsPrinters } from './schema';
import { newPhoto, newSheet } from '../domain/sheet';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./sheet-files', () => ({
  renderSheet: jest.fn(async () => Uint8Array.of(0xff, 0xd8)),
}));
jest.mock('./picture-files', () => ({
  deletePictures: jest.fn(),
  keepPicture: jest.fn(async () => undefined),
  keptPictures: jest.fn(() => new Map()),
  pageOf: jest.fn(),
  printsWithFiles: jest.fn(() => []),
}));
jest.mock('@/lib/local-printer', () => ({
  ...jest.requireActual('@/lib/local-printer'),
  canReachPrinters: () => true,
  askPrinter: jest.fn(),
  findPrinters: jest.fn(),
}));

const mockedAsk = jest.mocked(askPrinter);

const Operation = { print: 0x0002, cancel: 0x0008, job: 0x0009, jobs: 0x000a, printer: 0x000b };
type Answer = Uint8Array | Error;

/** An IPP answer has the shape of a request, with its status where the operation is. */
function answer(status: number, attributes: Parameters<typeof encodeRequest>[0]['jobAttributes']) {
  const bytes = encodeRequest({
    operation: 'print-job',
    requestId: 1,
    operationAttributes: [charset('attributes-charset', 'utf-8')],
    jobAttributes: attributes,
  });
  bytes[2] = status >> 8;
  bytes[3] = status & 0xff;
  return bytes;
}

/** A printer that answers each kind of question as told; ready, with postcard paper, otherwise. */
function printerSays(answers: { [operation: number]: (request: Uint8Array) => Answer }) {
  const asked: number[] = [];
  mockedAsk.mockImplementation(async (_, request) => {
    const operation = request[3] ?? 0;
    asked.push(operation);
    const reply = answers[operation]?.(request) ?? cp1500PrinterAnswer();
    if (reply instanceof Error) throw reply;
    return reply;
  });
  return asked;
}

/** The printer's own list with one job in it: `which` part of the list it is in, and its state. */
const listed = (which: string, name: () => string, state: number) => (request: Uint8Array) =>
  decodeResponse(request).attributes['which-jobs']?.[0] === which
    ? answer(0, [integer('job-id', 7), nameText('job-name', name()), integer('job-state', state)])
    : answer(0, []);

const accepted = () => answer(0, [integer('job-id', 4)]);
const lost = () => new PrinterConnectionError('no-answer');
const off = () => new PrinterConnectionError('unreachable');
const stopped = (reason: string) => () =>
  answer(0, [integer('printer-state', 5), nameText('printer-state-reasons', reason)]);

const printer = {
  id: 'p1',
  uuid: 'urn:uuid:1',
  name: 'SELPHY',
  host: '192.168.1.20',
  port: 631,
  createdAt: '2026-12-01T10:00:00.000Z',
  lastUsedAt: null,
};
const order: PrintOrderInput = {
  printer,
  sheet: newSheet(
    ['a', 'b', 'c'].map((id) => newPhoto(id, { width: 3000, height: 4000 })),
    'postcard',
  ),
  files: { photos: [], caption: null },
  copies: 2,
};

const otherOrder: PrintOrderInput = { ...order, sheet: { ...order.sheet, paper: 'card' } };

const jobs = () => readQuery(usePrintJobs);
const follow = () => readQuery(() => useFollowPrints(true));

beforeEach(async () => {
  jest.clearAllMocks();
  await openTestDatabase();
  getDb().insert(printsPrinters).values(printer).run();
});

describe('printing', () => {
  it('sends one job and follows it until it is printed', async () => {
    let state = 5;
    let name = '';
    const asked = printerSays({
      [Operation.print]: accepted,
      [Operation.job]: () => answer(0, [nameText('job-name', name), integer('job-state', state)]),
    });

    await expect(runMutation(usePrintPhoto, order)).resolves.toBe('printing');
    expect(asked).toEqual([Operation.printer, Operation.print]);
    const [sent] = await jobs();
    expect(sent).toMatchObject({ status: 'printing', printerJobId: 4, copies: 2, photos: 3 });

    name = sent?.id ?? '';
    await expect(follow()).resolves.toBe(1);
    state = 9;
    await expect(follow()).resolves.toBe(0);
    expect(await jobs()).toMatchObject([{ status: 'completed', problem: null }]);
  });

  it('never prints twice when the answer is lost: only the user can tell', async () => {
    const asked = printerSays({ [Operation.print]: lost });

    await expect(runMutation(usePrintPhoto, order)).resolves.toBe('unknown');
    expect(asked.filter((operation) => operation === Operation.print)).toHaveLength(1);
    expect(await jobs()).toMatchObject([{ status: 'unknown' }]);
  });

  it('finds a print whose answer was lost in the list of the printer', async () => {
    let name = '';
    const asked = printerSays({
      [Operation.print]: (request) => {
        name = String(decodeResponse(request).attributes['job-name']?.[0]);
        return lost();
      },
      [Operation.jobs]: listed('not-completed', () => name, 5),
      [Operation.job]: () => answer(0, [nameText('job-name', name), integer('job-state', 9)]),
    });

    await expect(runMutation(usePrintPhoto, order)).resolves.toBe('printing');
    expect(await jobs()).toMatchObject([{ status: 'printing', printerJobId: 7, doubt: null }]);
    await follow();
    expect(await jobs()).toMatchObject([{ status: 'completed', doubt: null }]);
    expect(asked.filter((operation) => operation === Operation.print)).toHaveLength(1);
  });

  it('goes on looking when the Wi-Fi is gone too, and never says that nothing was printed', async () => {
    let name = '';
    printerSays({
      [Operation.print]: (request) => {
        name = String(decodeResponse(request).attributes['job-name']?.[0]);
        return lost();
      },
      [Operation.jobs]: off,
    });
    await expect(runMutation(usePrintPhoto, order)).resolves.toBe('printing');
    expect(await jobs()).toMatchObject([{ status: 'printing', doubt: 'no-answer' }]);

    printerSays({ [Operation.jobs]: listed('completed', () => name, 9) });
    await expect(follow()).resolves.toBe(0);
    expect(await jobs()).toMatchObject([{ status: 'completed', doubt: null }]);
  });

  it.each([
    ['is off', off],
    ['refuses the photo', () => answer(0x0507, [])],
  ])('leaves nothing behind when the printer %s', async (_, reply) => {
    printerSays({ [Operation.print]: reply });

    await expect(runMutation(usePrintPhoto, order)).rejects.toThrow();
    expect(await jobs()).toEqual([]);
  });

  it('sends nothing to a printer with a jam or with other paper in it', async () => {
    const jammed = printerSays({ [Operation.printer]: stopped('media-jam-error') });
    await expect(runMutation(usePrintPhoto, order)).rejects.toMatchObject({
      reason: { kind: 'problem', problem: 'paper-jam' },
    });
    expect(jammed).toEqual([Operation.printer]);

    const otherPaper = printerSays({});
    await expect(runMutation(usePrintPhoto, otherOrder)).rejects.toMatchObject({
      reason: { kind: 'paper' },
    });
    expect(otherPaper).toEqual([Operation.printer]);
  });
});

describe('the picture of a print', () => {
  it('is kept as the printer got it, the right way up, and shown with the print', async () => {
    printerSays({ [Operation.print]: accepted });
    await runMutation(usePrintPhoto, { ...order, sheet: { ...order.sheet, sideways: true } });
    const [sent] = await jobs();
    if (!sent) throw new Error('no print');
    expect(keepPicture).toHaveBeenCalledWith(sent.id, Uint8Array.of(0xff, 0xd8), {
      paper: 'postcard',
      finish: 'borderless',
      sideways: true,
    });
    expect(sent.picture).toBeNull();

    jest.mocked(keptPictures).mockReturnValueOnce(new Map([[sent.id, 'file:///view.jpg']]));
    expect(await jobs()).toMatchObject([{ picture: 'file:///view.jpg' }]);
  });

  it('is not worth a failed print', async () => {
    printerSays({ [Operation.print]: accepted });
    jest.mocked(keepPicture).mockRejectedValueOnce(new Error('no space left'));

    await expect(runMutation(usePrintPhoto, order)).resolves.toBe('printing');
  });

  it('goes with a print that never reached the printer', async () => {
    printerSays({ [Operation.print]: off });
    await expect(runMutation(usePrintPhoto, order)).rejects.toThrow();

    expect(deletePictures).toHaveBeenCalledWith([jest.mocked(keepPicture).mock.calls[0]?.[0]]);
  });
});

describe('the list', () => {
  const add = (id: string, over: Partial<typeof printsJobs.$inferInsert> = {}) =>
    getDb()
      .insert(printsJobs)
      .values({
        id,
        printerId: 'p1',
        copies: 1,
        finish: 'border',
        status: 'completed',
        createdAt: `2026-12-2${id}T10:00:00.000Z`,
        ...over,
      })
      .run();
  const ids = async () => (await jobs())?.map(({ id }) => id);
  const archived = async () => (await readQuery(useArchivedPrints))?.map(({ id }) => id);

  it('puts prints away and back, but not one that is still going', async () => {
    add('1');
    add('2');
    add('3', { status: 'printing' });

    await runMutation(useArchivePrints, { ids: ['1', '2', '3'], archived: true });
    expect(await ids()).toEqual(['3']);
    expect(await archived()).toEqual(['2', '1']);
    await runMutation(useArchivePrints, { ids: ['1'], archived: false });
    expect(await ids()).toEqual(['3', '1']);
  });

  it('deletes prints, keeps their pictures as long as Undo is there, and takes them back', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] });
    add('1', { archivedAt: '2026-12-27T10:00:00.000Z', sideways: true });
    add('2', { status: 'sending' });
    const [before] = (await readQuery(useArchivedPrints)) ?? [];
    jest.mocked(printsWithFiles).mockReturnValue(['1']);

    const deleted = await runMutation(useDeletePrints, ['1', '2']);
    expect(await archived()).toEqual([]);
    expect(await ids()).toEqual(['2']);
    expect(deletePictures).not.toHaveBeenCalled();

    await runMutation(useUndeletePrints, deleted);
    expect(await readQuery(useArchivedPrints)).toEqual([before]);

    await runMutation(useDeletePrints, ['1']);
    jest.advanceTimersByTime(60_000);
    expect(deletePictures).toHaveBeenLastCalledWith(['1']);
  });

  it('lets pictures go after 30 days, not the prints', async () => {
    add('1');
    add('2');
    jest.mocked(printsWithFiles).mockReturnValue(['1', '2']);

    tidyPictures(Date.parse('2027-01-20T10:00:00.000Z'));
    expect(deletePictures).toHaveBeenLastCalledWith(['1']);
    expect(await ids()).toEqual(['2', '1']);
  });

  it('prints one again as it was, in as many copies as asked', async () => {
    add('1', { paper: 'card', photos: 4, sideways: true, archivedAt: '2026-12-27T10:00:00.000Z' });
    const job = await readQuery(() => usePrint('1'));
    if (!job) throw new Error('no print');
    expect(job.printer).toMatchObject({ name: 'SELPHY' });
    jest.mocked(pageOf).mockResolvedValue(Uint8Array.of(0xff, 0xd8, 0xaa));

    // The postcard paper that is in the printer now would cut it off.
    printerSays({ [Operation.print]: accepted });
    await expect(runMutation(usePrintAgain, { job, printer, copies: 3 })).rejects.toMatchObject({
      reason: { kind: 'paper' },
    });

    const again = { ...job, paper: 'postcard' as const };
    await expect(runMutation(usePrintAgain, { job: again, printer, copies: 3 })).resolves.toBe(
      'printing',
    );
    expect(await jobs()).toMatchObject([
      { copies: 3, photos: 4, sideways: true, finish: 'border', archivedAt: null },
    ]);
    expect(keepPicture).toHaveBeenLastCalledWith(
      expect.not.stringMatching(/^1$/),
      Uint8Array.of(0xff, 0xd8, 0xaa),
      expect.objectContaining({ sideways: true }),
    );
  });

  it('cannot print one again without its picture, and asks the printer nothing', async () => {
    add('1');
    const job = await readQuery(() => usePrint('1'));
    if (!job) throw new Error('no print');
    jest.mocked(pageOf).mockResolvedValue(null);
    const asked = printerSays({});

    await expect(runMutation(usePrintAgain, { job, printer, copies: 1 })).rejects.toMatchObject({
      name: 'PictureGoneError',
    });
    expect(asked).toEqual([]);
    expect(await readQuery(() => usePrint('deleted'))).toBeNull();
  });

  it('believes the user about every print, except while its photo is going out', async () => {
    add('1', { status: 'unknown', doubt: 'forgotten' });
    add('2', { status: 'completed' });
    add('3', { status: 'printing' });
    add('4', { status: 'sending' });
    add('5', { status: 'failed', problem: 'paper-jam' });

    await runMutation(useSettlePrint, { id: '1', outcome: { printed: true } });
    const failed = { printed: false, reason: 'colors' } as const;
    await runMutation(useSettlePrint, { id: '2', outcome: failed });
    await runMutation(useSettlePrint, { id: '3', outcome: { printed: true } });
    const none = await runMutation(useSettlePrint, { id: '4', outcome: { printed: true } });
    await runMutation(useSettlePrint, { id: '5', outcome: { printed: true } });
    expect(none).toBeNull();
    const settledAt = expect.any(String);
    expect(await jobs()).toMatchObject([
      { status: 'completed', problem: null, hiveSaid: 'failed', doubt: null, settledAt },
      { status: 'sending', hiveSaid: null, settledAt: null },
      { status: 'completed', hiveSaid: 'printing', doubt: 'no-end', settledAt },
      { status: 'failed', problem: 'colors', hiveSaid: 'completed', doubt: null, settledAt },
      { status: 'completed', hiveSaid: 'unknown', doubt: 'forgotten', settledAt },
    ]);
  });

  it('remembers what Hive said first, and puts everything back with Undo', async () => {
    add('1', { status: 'unknown', doubt: 'closed' });
    const first = await jobs();

    const before = await runMutation(useSettlePrint, { id: '1', outcome: { printed: true } });
    await runMutation(useSettlePrint, { id: '1', outcome: { printed: false, reason: 'marks' } });
    expect(await jobs()).toMatchObject([{ status: 'failed', hiveSaid: 'unknown' }]);
    if (!before) throw new Error('nothing to undo');
    await runMutation(useUnsettlePrint, before);
    expect(await jobs()).toEqual(first);
  });

  it('counts what went wrong, the archive too', async () => {
    add('1');
    add('2', { status: 'failed', problem: 'colors', archivedAt: '2026-12-27T10:00:00.000Z' });

    expect(await readQuery(usePrintRecord)).toMatchObject({
      printed: 1,
      ended: 2,
      reasons: [{ label: 'Wrong colors', count: 1 }],
    });
  });
});

describe('following a print', () => {
  const going = (over: Partial<typeof printsJobs.$inferInsert> = {}) =>
    getDb()
      .insert(printsJobs)
      .values({
        id: 'j1',
        printerId: 'p1',
        printerJobId: 1,
        paper: 'postcard',
        copies: 1,
        finish: 'borderless',
        status: 'printing',
        createdAt: new Date().toISOString(),
        ...over,
      })
      .run();
  const jobSays = (state: number, name = 'j1') =>
    answer(0, [nameText('job-name', name), integer('job-state', state)]);

  it('says why it failed: the job itself does not', async () => {
    going();
    printerSays({
      [Operation.job]: () => jobSays(8),
      [Operation.printer]: stopped('media-jam-error'),
    });

    await follow();
    expect(await jobs()).toMatchObject([{ status: 'failed', problem: 'paper-jam' }]);
  });

  it.each([
    ['the printer forgot it', () => answer(0x0406, [])],
    ['the number now belongs to another job', () => jobSays(9, 'other')],
  ])('does not guess when %s', async (_, reply) => {
    going();
    printerSays({ [Operation.job]: reply });

    await follow();
    expect(await jobs()).toMatchObject([{ status: 'unknown' }]);
  });

  it('waits while the printer is out of reach, but not for ever', async () => {
    going();
    going({ id: 'old', createdAt: '2026-12-01T10:00:00.000Z' });
    printerSays({ [Operation.job]: off });

    await expect(follow()).resolves.toBe(1);
    expect(await jobs()).toMatchObject([
      { id: 'j1', status: 'printing' },
      { id: 'old', status: 'unknown' },
    ]);
  });

  it('looks for a print that was cut off when Hive closed', async () => {
    going({ status: 'sending', printerJobId: null });
    printerSays({ [Operation.jobs]: off });
    await expect(follow()).resolves.toBe(1);
    expect(await jobs()).toMatchObject([{ status: 'printing', doubt: 'closed' }]);

    printerSays({ [Operation.jobs]: listed('completed', () => 'j1', 9) });
    await follow();
    expect(await jobs()).toMatchObject([{ status: 'completed', doubt: null }]);
  });

  it('asks the user when the printer does not have it either', async () => {
    going({ status: 'sending', printerJobId: null });
    const asked = printerSays({});

    await follow();
    expect(await jobs()).toMatchObject([{ status: 'unknown', doubt: 'closed' }]);
    expect(asked).toEqual([Operation.jobs, Operation.jobs]);
  });

  it.each([
    ['refuses the question', () => answer(0x0407, [])],
    ['gives an answer nobody can read', () => Uint8Array.of(1, 1, 0)],
    ['gave the number to another job', () => jobSays(9, 'other')],
  ])('finds a print by its name when the printer %s', async (_, reply) => {
    going();
    printerSays({
      [Operation.job]: reply,
      [Operation.jobs]: listed('completed', () => 'j1', 9),
    });

    await expect(follow()).resolves.toBe(0);
    expect(await jobs()).toMatchObject([{ status: 'completed', doubt: null }]);
  });

  it('says why a print it found by its name failed', async () => {
    going();
    printerSays({
      [Operation.job]: () => answer(0x0406, []),
      [Operation.jobs]: listed('completed', () => 'j1', 8),
      [Operation.printer]: stopped('marker-supply-empty-error'),
    });

    await follow();
    expect(await jobs()).toMatchObject([{ status: 'failed', problem: 'no-ribbon' }]);
  });

  it('waits when the printer cannot answer now', async () => {
    going();
    printerSays({ [Operation.job]: () => answer(0x0507, []) });

    await expect(follow()).resolves.toBe(1);
    expect(await jobs()).toMatchObject([{ status: 'printing' }]);
  });

  it('does not say Printing for ever: a ready printer is not printing it', async () => {
    const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
    going({ createdAt: minutesAgo(4) });
    printerSays({ [Operation.job]: () => jobSays(5) });
    await expect(follow()).resolves.toBe(1);

    // Six minutes for one copy, and the printer waits for paper: that can still come out.
    getDb()
      .update(printsJobs)
      .set({ createdAt: minutesAgo(6) })
      .run();
    printerSays({
      [Operation.job]: () => jobSays(5),
      [Operation.printer]: stopped('media-empty-error'),
    });
    await expect(follow()).resolves.toBe(1);

    printerSays({ [Operation.job]: () => jobSays(5) });
    await expect(follow()).resolves.toBe(0);
    expect(await jobs()).toMatchObject([{ status: 'unknown', doubt: 'no-end' }]);
  });

  it('leaves a print alone once the user said how it ended', async () => {
    going();
    const before = await runMutation(useSettlePrint, { id: 'j1', outcome: { printed: true } });
    const asked = printerSays({ [Operation.job]: () => jobSays(8) });
    await expect(follow()).resolves.toBe(0);
    expect(asked).toEqual([]);
    expect(await jobs()).toMatchObject([{ status: 'completed' }]);
    if (!before) throw new Error('nothing to undo');
    await runMutation(useUnsettlePrint, before);

    // Said while the printer was being asked: its answer comes too late.
    printerSays({
      [Operation.job]: () => {
        getDb().update(printsJobs).set({ status: 'completed' }).run();
        return jobSays(8);
      },
    });
    await follow();
    expect(await jobs()).toMatchObject([{ status: 'completed', problem: null }]);
  });

  it('asks the printer to stop', async () => {
    going();
    const asked = printerSays({ [Operation.cancel]: () => answer(0, []) });
    const [job] = await jobs();
    if (!job) throw new Error('no job');

    await runMutation(useCancelPrint, job);
    expect(asked).toEqual([Operation.cancel]);
  });
});

describe('printers', () => {
  const identity = (model: string, uuid: string) => () =>
    answer(0, [
      nameText('printer-make-and-model', model),
      nameText('printer-info', 'Kitchen'),
      nameText('printer-uuid', uuid),
    ]);

  it('gives a known printer its new address instead of saving it twice', async () => {
    printerSays({ [Operation.printer]: identity('Canon SELPHY CP1500 HTTP', 'urn:uuid:1') });

    await runMutation(useSavePrinter, { host: '192.168.1.77', port: 631 });
    expect(await readQuery(usePrinters)).toMatchObject([
      { id: 'p1', host: '192.168.1.77', name: 'Kitchen' },
    ]);
  });

  it('saves a second one, and turns down another make', async () => {
    printerSays({ [Operation.printer]: identity('Canon SELPHY CP1500 HTTP', 'urn:uuid:2') });
    await runMutation(useSavePrinter, { host: '192.168.1.30', port: 631 });
    expect(await readQuery(usePrinters)).toHaveLength(2);

    printerSays({ [Operation.printer]: identity('Office LaserJet', 'urn:uuid:3') });
    await expect(
      runMutation(useSavePrinter, { host: '192.168.1.31', port: 631 }),
    ).rejects.toMatchObject({ name: 'NotSelphyError' });
    expect(await readQuery(usePrinters)).toHaveLength(2);
  });

  it('reads the state, and an answer that never came as out of reach', async () => {
    printerSays({});
    expect(await readQuery(() => usePrinterStatus('p1'))).toEqual({
      state: 'ready',
      problem: null,
      paper: 'postcard',
    });

    printerSays({ [Operation.printer]: off });
    expect(await readQuery(() => usePrinterStatus('p1'))).toMatchObject({ state: 'unreachable' });
  });

  it('lists only SELPHY printers', async () => {
    const selphy = { name: 'Canon SELPHY CP1500', host: '192.168.1.20', port: 631 };
    jest.mocked(findPrinters).mockResolvedValue([{ ...selphy, name: 'Office' }, selphy]);

    expect(await readQuery(useNearbyPrinters)).toEqual([selphy]);
  });
});
