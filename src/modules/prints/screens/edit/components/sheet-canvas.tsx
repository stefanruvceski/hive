import { type ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { logAppError } from '@/lib/error-log';

import type { PickedPhoto } from '../../../data/photo-files';
import { createSheetPainter, type SheetPainter } from '../../../data/sheet-painter';
import { layoutOf } from '../../../domain/arrange';
import type { Sheet } from '../../../domain/sheet';

type Props = {
  sheet: Sheet;
  photos: readonly PickedPhoto[];
  /** Without looks, to compare. */
  plain: boolean;
  /** Drawing does not work on this phone. */
  onFailed: () => void;
};

type Surface = { gl: ExpoWebGLRenderingContext; painter: SheetPainter };

/** The sheet, drawn by the same code that draws it for the printer. */
export function SheetCanvas({ sheet, photos, plain, onFailed }: Props) {
  const [surface, setSurface] = useState<Surface | null>(null);

  const open = (gl: ExpoWebGLRenderingContext) => {
    try {
      setSurface({ gl, painter: createSheetPainter(gl) });
    } catch (error) {
      logAppError('prints canvas', error);
      onFailed();
    }
  };

  useEffect(() => {
    if (!surface) return;
    const { gl, painter } = surface;
    try {
      const wanted = new Set(sheet.photos.map(({ id }) => id));
      for (const { id, preview, width, height } of photos) {
        if (!wanted.has(id)) painter.forget(id);
        else if (!painter.has(id)) painter.load(id, { localUri: preview, width, height });
      }
      const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
      painter.paint(sheet, layoutOf(sheet), { kind: 'paper', width, height }, plain);
      gl.endFrameEXP();
    } catch (error) {
      // An error in a frame would close the app.
      logAppError('prints canvas', error);
      onFailed();
    }
  }, [surface, sheet, photos, plain, onFailed]);

  return <GLView onContextCreate={open} style={styles.fill} />;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
