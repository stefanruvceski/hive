// Jest only: stands in for expo-image-manipulator over the files of fake-expo-file-system. It draws
// nothing; it keeps the sizes right and notes what was asked for.
import { testFiles } from '@/lib/db/testing/fake-expo-file-system';

import { encodeGreyPng } from '../../domain/png';

export const SaveFormat = { JPEG: 'jpeg', PNG: 'png' };

/** The size of every picture that is opened, before anything is done to it. */
export const pictures = { width: 600, height: 900, broken: false, steps: [] as unknown[], open: 0 };

type Size = { width: number; height: number };
let count = 0;

function context(size: Size) {
  const self = {
    resize(to: Size) {
      pictures.steps.push({ resize: to });
      Object.assign(size, to);
      return self;
    },
    crop(to: Size & { originX: number; originY: number }) {
      pictures.steps.push({ crop: to });
      Object.assign(size, { width: to.width, height: to.height });
      return self;
    },
    release() {
      pictures.open -= 1;
    },
    async renderAsync() {
      if (pictures.broken) throw new Error('not a picture');
      pictures.open += 1;
      const { width, height } = size;
      return {
        width,
        height,
        release: () => {
          pictures.open -= 1;
        },
        saveAsync: async ({ format }: { format: string }) => {
          count += 1;
          const path = `/data/cache/image-${count}.${format}`;
          const bytes =
            format === SaveFormat.PNG
              ? encodeGreyPng(width, height, new Uint8Array(width * height).fill(255))
              : Uint8Array.of(0xff, 0xd8, 0xff, count);
          testFiles.set(path, Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
          return { uri: `file://${path}`, width, height };
        },
      };
    },
  };
  return self;
}

export const ImageManipulator = {
  manipulate(source: string | Size, limits: { maxWidth?: number; maxHeight?: number } = {}) {
    if (typeof source !== 'string') {
      // A context over a picture that is open already is released by itself.
      pictures.open += 1;
      return context({ width: source.width, height: source.height });
    }
    const { width, height } = pictures;
    const scale = Math.min(
      1,
      (limits.maxWidth ?? width) / width,
      (limits.maxHeight ?? height) / height,
    );
    return context({ width: Math.round(width * scale), height: Math.round(height * scale) });
  },
};
