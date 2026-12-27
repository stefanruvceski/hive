import { getDb } from '@/lib/db/client';
import { openTestDatabase } from '@/lib/db/testing';
import { readQuery, runMutation } from '@/lib/db/testing/hooks';
import { charset, encodeRequest, integer, nameText } from '@/lib/ipp/message';
import { cp1500PrinterAnswer } from '@/lib/ipp/testing/cp1500-answer';
import { askPrinter, findPrinters, PrinterConnectionError } from '@/lib/local-printer';

import {
  type PrintOrderInput,
  useCancelPrint,
  useFollowPrints,
  useNearbyPrinters,
  usePrinters,
  usePrinterStatus,
  usePrintJobs,
  usePrintPhoto,
  useSavePrinter,
} from './queries';
import { printsJobs, printsPrinters } from './schema';
import { newPhoto, newSheet } from '../domain/sheet';

jest.mock('expo-sqlite', () => jest.requireActual('@/lib/db/testing/node-expo-sqlite'));
jest.mock('./sheet-files', () => ({
  renderSheet: jest.fn(async () => Uint8Array.of(0xff, 0xd8)),
}));
jest.mock('@/lib/local-printer', () => ({
  ...jest.requireActual('@/lib/local-printer'),
  canReachPrinters: () => true,
  askPrinter: jest.fn(),
  findPrinters: jest.fn(),
}));

const mockedAsk = jest.mocked(askPrinter);

const Operation = { print: 0x0002, cancel: 0x0008, job: 0x0009, printer: 0x000b };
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

  it('settles a print that was cut off when Hive closed', async () => {
    going({ status: 'sending', printerJobId: null });
    const asked = printerSays({});

    await follow();
    expect(await jobs()).toMatchObject([{ status: 'unknown' }]);
    expect(asked).toEqual([]);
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
