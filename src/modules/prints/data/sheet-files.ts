// Turns a sheet into a picture, away from the screen.
import { File, Paths } from 'expo-file-system';
import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { shareAsync } from 'expo-sharing';

import type { PickedPhoto } from './photo-files';
import { CAPTION, createSheetPainter, type PaintTarget, type SheetPainter } from './sheet-painter';
import { layoutOf } from '../domain/arrange';
import { autoLook, type Look } from '../domain/looks';
import { visibleOf } from '../domain/papers';
import { newPhoto, newSheet, type Sheet } from '../domain/sheet';

/** Runs `work` with a drawing surface of its own, `width` by `height`, and always gives it back. */
async function offScreen<T>(
  { width, height }: { width: number; height: number },
  work: (gl: ExpoWebGLRenderingContext, painter: SheetPainter) => T | Promise<T>,
): Promise<T> {
  const gl = await GLView.createContextAsync();
  try {
    const canvas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, canvas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, canvas, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('No room to draw the sheet');
    }
    return await work(gl, createSheetPainter(gl));
  } finally {
    await GLView.destroyContextAsync(gl);
  }
}

export type SheetFiles = {
  photos: readonly PickedPhoto[];
  /** The caption drawn as a picture with holes, as large as what stays on the paper. */
  caption: string | null;
};

/** The size of the finished picture. A sheet on its side is still printed upright. */
function sizeOf(sheet: Sheet, kind: PaintTarget['kind']): PaintTarget {
  const { page } = layoutOf(sheet);
  if (kind === 'paper') {
    const { width, height } = visibleOf(page);
    return { kind, width, height };
  }
  return sheet.sideways
    ? { kind, width: page.height, height: page.width }
    : { kind, width: page.width, height: page.height };
}

/** Draws the sheet into a JPEG in the cache. The caller deletes it. */
async function drawSheet(
  sheet: Sheet,
  files: SheetFiles,
  kind: PaintTarget['kind'],
): Promise<File> {
  const layout = layoutOf(sheet);
  const target = sizeOf(sheet, kind);
  const used = new Set(layout.slots.map(({ photo }) => photo));
  const uri = await offScreen(target, async (gl, painter) => {
    for (const { id, uri: localUri, width, height } of files.photos) {
      if (used.has(id)) painter.load(id, { localUri, width, height });
    }
    if (files.caption) {
      const { width, height } = visibleOf(layout.page);
      painter.load(CAPTION, { localUri: files.caption, width, height });
    }
    painter.paint(sheet, layout, target);
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(`The sheet could not be drawn (${error})`);
    // Hands the steps over; the snapshot reads what is drawn by then.
    gl.endFrameEXP();
    const { width, height } = target;
    const picture = await GLView.takeSnapshotAsync(gl, {
      rect: { x: 0, y: 0, width, height },
      format: 'jpeg',
      compress: 0.95,
    });
    return String(picture.uri);
  });
  return new File(uri);
}

/** The bytes to print. */
export async function renderSheet(sheet: Sheet, files: SheetFiles): Promise<Uint8Array> {
  const file = await drawSheet(sheet, files, 'print');
  try {
    return await file.bytes();
  } finally {
    file.delete();
  }
}

/** The sheet as it will look on the paper, to any other app. */
export async function shareSheet(sheet: Sheet, files: SheetFiles): Promise<void> {
  const file = await drawSheet(sheet, files, 'paper');
  // Not deleted here: the other app may still be reading it. The phone clears the cache.
  await shareAsync(file.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg' });
}

/** Small on purpose: only the tones count. */
const TONES = { width: 48, height: 64 };

/** What Auto suggests for a photo. */
export async function suggestLook({ id, preview, width, height }: PickedPhoto) {
  return offScreen(TONES, (gl, painter): Partial<Look> => {
    const sheet = { ...newSheet([newPhoto(id, { width, height })], 'postcard'), sideways: false };
    painter.load(id, { localUri: preview, width, height });
    painter.paint(sheet, layoutOf(sheet), { kind: 'paper', ...TONES });
    const pixels = new Uint8Array(TONES.width * TONES.height * 4);
    gl.readPixels(0, 0, TONES.width, TONES.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return autoLook(pixels);
  });
}

type Drawing = {
  toDataURL: (done: (base64: string) => void, options?: { width: number; height: number }) => void;
};
const DRAWING_TIMEOUT_MS = 10_000;

/** Saves the caption, drawn on screen, as a picture of the size it is printed at. */
export async function saveCaption(drawing: Drawing, sheet: Sheet): Promise<string> {
  const { width, height } = visibleOf(layoutOf(sheet).page);
  const base64 = await new Promise<string>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('The caption took too long')),
      DRAWING_TIMEOUT_MS,
    );
    drawing.toDataURL(
      (picture) => {
        clearTimeout(timer);
        resolve(picture);
      },
      { width, height },
    );
  });
  const bytes = Uint8Array.from(atob(base64.replace(/\s/g, '')), (c) => c.charCodeAt(0));
  const file = new File(Paths.cache, 'prints-caption.png');
  file.create({ overwrite: true });
  await file.write(bytes);
  return file.uri;
}
