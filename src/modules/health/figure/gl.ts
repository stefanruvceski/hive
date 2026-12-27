// Runs the three.js scene inside an Expo GL view. The phone decodes the textures natively; three
// only gets handles to them.
import type { ExpoWebGLRenderingContext } from 'expo-gl';
import { ExternalTexture, WebGLRenderer } from 'three';

import { type BodyTextures, prepareBody } from './body-mesh';
import { localFile } from './local-file';
import { type Show, Stage, type View } from './stage';
import type { BodyData } from './types';

const sources = {
  color: require('../../../../assets/figure/skin.jpg') as number,
  relief: require('../../../../assets/figure/relief.jpg') as number,
  lines: require('../../../../assets/figure/muscle-lines.jpg') as number,
  // Numbers, not a picture: it must stay lossless.
  muscles: require('../../../../assets/figure/muscles.png') as number,
};

/** three asks for a canvas; everything it touches on it is here. */
function canvasFor(gl: ExpoWebGLRenderingContext) {
  return {
    width: gl.drawingBufferWidth,
    height: gl.drawingBufferHeight,
    clientWidth: gl.drawingBufferWidth,
    clientHeight: gl.drawingBufferHeight,
    style: {},
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    getContext: () => gl,
  } as unknown as HTMLCanvasElement;
}

/** Expo GL knows two of these settings and logs a warning for every other one three tries. */
function quiet(gl: ExpoWebGLRenderingContext) {
  const set = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (name: number, value: number | boolean) => {
    if (name === gl.UNPACK_FLIP_Y_WEBGL || name === gl.UNPACK_ALIGNMENT) set(name, value);
  };
}

async function texture(gl: ExpoWebGLRenderingContext, source: number, kind: keyof BodyTextures) {
  const file = await localFile(source);
  const handle = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, handle);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    kind === 'color' ? gl.SRGB8_ALPHA8 : gl.RGBA8,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    // Expo GL reads the file itself from its local address.
    file as unknown as ImageData,
  );
  const exact = kind === 'muscles';
  if (!exact) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    exact ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, exact ? gl.NEAREST : gl.LINEAR);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return new ExternalTexture(handle);
}

export class FigureScene {
  private stopped = false;

  private constructor(
    private readonly gl: ExpoWebGLRenderingContext,
    private readonly stage: Stage,
  ) {}

  /** Null when it is no longer `wanted` by the time the files are read. */
  static async open(
    gl: ExpoWebGLRenderingContext,
    wanted: () => boolean,
  ): Promise<FigureScene | null> {
    quiet(gl);
    // Half a megabyte: read when the first figure is drawn.
    const data = require('../../../../assets/figure/body.json') as BodyData;
    const [color, relief, lines, muscles] = await Promise.all([
      texture(gl, sources.color, 'color'),
      texture(gl, sources.relief, 'relief'),
      texture(gl, sources.lines, 'lines'),
      texture(gl, sources.muscles, 'muscles'),
      prepareBody(data),
    ]);
    if (!wanted()) return null;
    const renderer = new WebGLRenderer({ canvas: canvasFor(gl), context: gl, alpha: true });
    renderer.setSize(gl.drawingBufferWidth, gl.drawingBufferHeight, false);
    return new FigureScene(gl, new Stage(renderer, data, { color, relief, lines, muscles }));
  }

  draw(show: Show, time: number, kg: number, view: View) {
    if (this.stopped) return;
    this.stage.show(show);
    this.stage.render(time, kg, view, this.gl.drawingBufferWidth, this.gl.drawingBufferHeight);
    this.gl.endFrameEXP();
  }

  close() {
    this.stopped = true;
    this.stage.dispose();
  }
}
