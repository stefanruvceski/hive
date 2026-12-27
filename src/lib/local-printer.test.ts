import { requireOptionalNativeModule } from 'expo';

import { askPrinter, canReachPrinters, findPrinters } from './local-printer';

jest.mock('expo', () => ({ requireOptionalNativeModule: jest.fn() }));
const mockedModule = jest.mocked(requireOptionalNativeModule);
const printer = { host: '192.168.1.20', port: 631 };

describe('a phone without the native part (iOS)', () => {
  it('says so instead of failing in some other way', async () => {
    mockedModule.mockReturnValue(null);

    expect(canReachPrinters()).toBe(false);
    await expect(findPrinters()).rejects.toMatchObject({ kind: 'unsupported' });
    await expect(askPrinter(printer, new Uint8Array())).rejects.toMatchObject({
      kind: 'unsupported',
    });
  });
});

describe('a phone with it', () => {
  const find = jest.fn();
  const post = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    mockedModule.mockReturnValue({ find, post });
  });

  it('lists the printers and drops what is not one', async () => {
    find.mockResolvedValue([{ name: 'SELPHY', ...printer }, { name: 'broken' }, null]);

    await expect(findPrinters()).resolves.toEqual([{ name: 'SELPHY', ...printer }]);
  });

  it('passes the bytes both ways', async () => {
    post.mockResolvedValue(Uint8Array.of(2));

    await expect(askPrinter(printer, Uint8Array.of(1))).resolves.toEqual(Uint8Array.of(2));
    expect(post).toHaveBeenCalledWith(printer.host, 631, Uint8Array.of(1), expect.any(Number));
  });

  it.each([
    ['ERR_PRINTER_UNREACHABLE', 'unreachable'],
    ['ERR_PRINTER_NO_ANSWER', 'no-answer'],
    ['ERR_PRINTER_ADDRESS', 'address'],
    ['ERR_SOMETHING_ELSE', 'no-answer'],
  ])('%s means %s, and the message keeps the address out', async (code, kind) => {
    post.mockRejectedValue(Object.assign(new Error(`failed at ${printer.host}`), { code }));

    const error: unknown = await askPrinter(printer, new Uint8Array()).catch((e: unknown) => e);
    expect(error).toMatchObject({ kind });
    expect(String(error)).not.toContain(printer.host);
  });
});
