import { GLView } from 'expo-gl';
import { shareAsync } from 'expo-sharing';

import { renderSheet, saveCaption, shareSheet, suggestLook } from './sheet-files';
import { createSheetPainter } from './sheet-painter';
import { newPhoto, newSheet } from '../domain/sheet';

const mockBytes = Uint8Array.of(0xff, 0xd8);
const mockFile = { bytes: jest.fn(), delete: jest.fn(), create: jest.fn(), write: jest.fn() };
jest.mock('expo-file-system', () => ({
  Paths: { cache: 'file:///cache' },
  File: jest.fn((...parts: string[]) => ({ ...mockFile, uri: parts.join('/') })),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-gl', () => ({
  GLView: {
    createContextAsync: jest.fn(),
    destroyContextAsync: jest.fn(),
    takeSnapshotAsync: jest.fn(),
  },
}));
jest.mock('./sheet-painter', () => ({ CAPTION: 'caption', createSheetPainter: jest.fn() }));

const painter = { load: jest.fn(), paint: jest.fn(), has: jest.fn(), forget: jest.fn() };
const gl = {
  // Awaited: it must not look like a promise.
  then: null,
  NO_ERROR: 0,
  FRAMEBUFFER_COMPLETE: 1,
  checkFramebufferStatus: () => 1,
  getError: jest.fn(() => 0),
  readPixels: jest.fn(),
  endFrameEXP: jest.fn(),
};
const context = new Proxy<Record<string, unknown>>(gl, {
  get: (all, name: string) => (name in all ? all[name] : () => ({})),
});

const picked = (id: string) => ({
  id,
  uri: `file:///${id}.jpg`,
  preview: `file:///${id}-small.jpg`,
  width: 4000,
  height: 3000,
});
const photos = [picked('a'), picked('b')];
const sheet = newSheet(
  photos.map((photo) => newPhoto(photo.id, photo)),
  'postcard',
);

beforeEach(() => {
  jest.clearAllMocks();
  gl.getError.mockReturnValue(0);
  mockFile.bytes.mockResolvedValue(mockBytes);
  jest.mocked(createSheetPainter).mockReturnValue(painter);
  jest.mocked(GLView.createContextAsync).mockResolvedValue(context as never);
  jest.mocked(GLView.takeSnapshotAsync).mockResolvedValue({ uri: 'file:///out.jpeg' } as never);
});

describe('renderSheet', () => {
  it('draws the large photos upright at 300 dpi and leaves no file behind', async () => {
    await expect(renderSheet(sheet, { photos, caption: null })).resolves.toEqual(mockBytes);

    expect(painter.load).toHaveBeenCalledWith(
      'a',
      expect.objectContaining({ localUri: 'file:///a.jpg' }),
    );
    expect(painter.paint).toHaveBeenCalledWith(sheet, expect.anything(), {
      kind: 'print',
      width: 1181,
      height: 1748,
    });
    expect(mockFile.delete).toHaveBeenCalledTimes(1);
    expect(GLView.destroyContextAsync).toHaveBeenCalledTimes(1);
  });

  it('sends a sideways sheet upright too', async () => {
    await renderSheet({ ...sheet, sideways: true }, { photos, caption: null });

    expect(painter.paint.mock.calls[0]?.[2]).toMatchObject({ width: 1181, height: 1748 });
  });

  it('reads only the photos that are on the sheet', async () => {
    const one = { ...sheet, arrangement: { kind: 'repeat', count: 4, photo: 'b' } as const };
    await renderSheet(one, { photos, caption: null });

    expect(painter.load.mock.calls.map(([id]) => id)).toEqual(['b']);
  });

  it('fails instead of printing half a sheet, and frees the memory', async () => {
    gl.getError.mockReturnValue(1285);

    await expect(renderSheet(sheet, { photos, caption: null })).rejects.toThrow(
      /could not be drawn/,
    );
    expect(GLView.takeSnapshotAsync).not.toHaveBeenCalled();
    expect(GLView.destroyContextAsync).toHaveBeenCalledTimes(1);
  });
});

it('shares what stays on the paper, with its caption', async () => {
  await shareSheet(sheet, { photos, caption: 'file:///caption.png' });

  expect(painter.load).toHaveBeenLastCalledWith(
    'caption',
    expect.objectContaining({ localUri: 'file:///caption.png' }),
  );
  expect(painter.paint.mock.calls[0]?.[2]).toEqual({ kind: 'paper', width: 1099, height: 1638 });
  expect(shareAsync).toHaveBeenCalledWith('file:///out.jpeg', expect.anything());
});

it('suggests a look from a small copy', async () => {
  gl.readPixels.mockImplementation((...args: unknown[]) => {
    const pixels = args[6];
    if (pixels instanceof Uint8Array) for (let i = 0; i < pixels.length; i++) pixels[i] = i % 90;
  });

  expect((await suggestLook(photos[0] ?? picked('a'))).brightness).toBeGreaterThan(0);
  expect(painter.load).toHaveBeenCalledWith(
    'a',
    expect.objectContaining({ localUri: 'file:///a-small.jpg' }),
  );
  // Only what stays on the paper: past the photo the page is white, which is not the photo's tone.
  expect(painter.paint.mock.calls[0]?.[2]).toMatchObject({ kind: 'paper' });
});

it('saves the caption as large as it is printed', async () => {
  const toDataURL = jest.fn((done: (base64: string) => void) => done(btoa('png')));

  await expect(saveCaption({ toDataURL }, sheet)).resolves.toBe('file:///cache/prints-caption.png');
  expect(toDataURL).toHaveBeenCalledWith(expect.any(Function), { width: 1099, height: 1638 });
  expect(mockFile.write).toHaveBeenCalledWith(Uint8Array.from('png', (c) => c.charCodeAt(0)));
});
