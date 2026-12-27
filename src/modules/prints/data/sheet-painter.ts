// Draws a sheet with OpenGL: the same steps for the screen and for the printer.
import { fragmentShader, vertexShader } from './sheet-shader';
import { type Layout, photoMatrix, type Slot } from '../domain/arrange';
import { adjustments, filterMatrix } from '../domain/looks';
import { visibleOf } from '../domain/papers';
import { type Sheet, sheetColors, type SheetPhoto } from '../domain/sheet';

/** What `texImage2D` takes: `{ localUri }` in the app (expo-gl), a picture in a browser. */
export type PhotoSource = TexImageSource | { localUri: string; width: number; height: number };

/**
 * `paper`: what stays on the paper, as it is held. `print`: the whole page, always upright, because
 * that is how the paper goes through the printer.
 */
export type PaintTarget = { kind: 'paper' | 'print'; width: number; height: number };

const colors = {
  frame: sheetColors.white.rgb,
  cut: [150, 150, 150],
} as const;

const uniformNames = [
  'uToClip',
  'uMiddle',
  'uHalf',
  'uLean',
  'uPixel',
  'uCorners',
  'uFrame',
  'uFill',
  'uHasPhoto',
  'uPhoto',
  'uU',
  'uV',
  'uFilter',
  'uLift',
  ...adjustments.map(({ id }) => uniformOf(id)),
] as const;

function uniformOf<T extends string>(id: T) {
  return `u${id.charAt(0).toUpperCase()}${id.slice(1)}` as const;
}

/** From a pixel of the page to OpenGL's -1..1, column by column. */
function toClip({ page }: Layout, sideways: boolean, kind: PaintTarget['kind']): number[] {
  if (kind === 'paper') {
    const { x, y, width, height } = visibleOf(page);
    return [2 / width, 0, 0, 0, -2 / height, 0, (-2 * x) / width - 1, 1 + (2 * y) / height, 1];
  }
  // A page on its side is turned a quarter clockwise: its left end comes out first.
  return sideways
    ? [0, -2 / page.width, 0, -2 / page.height, 0, 0, 1, 1, 1]
    : [2 / page.width, 0, 0, 0, -2 / page.height, 0, -1, 1, 1];
}

/** The id the caption's picture is loaded under. */
export const CAPTION = 'caption';

export type SheetPainter = {
  /** Puts a photo in the memory of the graphics chip. */
  load: (id: string, source: PhotoSource) => void;
  has: (id: string) => boolean;
  forget: (id: string) => void;
  /** Photos not loaded yet are drawn as empty places. A caption is drawn once it is loaded. */
  paint: (sheet: Sheet, layout: Layout, target: PaintTarget, plain?: boolean) => void;
};

function compile(gl: WebGL2RenderingContext) {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShader],
    [gl.FRAGMENT_SHADER, fragmentShader],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) throw new Error('No shader could be made');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`The shader does not compile: ${gl.getShaderInfoLog(shader)}`);
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(`The shaders do not link: ${gl.getProgramInfoLog(program)}`);
  }
  return program;
}

export function createSheetPainter(gl: WebGL2RenderingContext): SheetPainter {
  const program = compile(gl);
  gl.useProgram(program);
  const at = Object.fromEntries(
    uniformNames.map((name) => [name, gl.getUniformLocation(program, name)]),
  );
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'aCorner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  const textures = new Map<string, WebGLTexture>();

  const load = (id: string, source: PhotoSource) => {
    forget(id);
    const texture = gl.createTexture();
    textures.set(id, texture);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    // expo-gl reads the file itself from `{ localUri }`, which the DOM types do not know.
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };

  const forget = (id: string) => {
    const texture = textures.get(id);
    if (texture) gl.deleteTexture(texture);
    textures.delete(id);
  };

  const uniform = (name: (typeof uniformNames)[number]) => at[name] ?? null;
  const fill = ([r, g, b]: readonly [number, number, number]) =>
    gl.uniform3f(uniform('uFill'), r / 255, g / 255, b / 255);
  const box = (
    { x, y, width, height }: Pick<Slot, 'x' | 'y' | 'width' | 'height'>,
    angle: number,
  ) => {
    gl.uniform2f(uniform('uMiddle'), x, y);
    gl.uniform2f(uniform('uHalf'), width / 2, height / 2);
    const lean = (angle * Math.PI) / 180;
    gl.uniform2f(uniform('uLean'), Math.cos(lean), Math.sin(lean));
  };

  const paintSlot = (slot: Slot, photo: SheetPhoto, plain: boolean) => {
    const texture = textures.get(photo.id);
    box(slot, slot.angle);
    gl.uniform1f(uniform('uCorners'), slot.corners);
    gl.uniform1f(uniform('uFrame'), slot.frame);
    gl.uniform1f(uniform('uHasPhoto'), texture ? 1 : 0);
    fill(slot.frame > 0 ? colors.frame : sheetColors.grey.rgb);
    if (texture) {
      gl.bindTexture(gl.TEXTURE_2D, texture);
      const [a, b, c, d, e, f] = photoMatrix(photo, slot);
      gl.uniform3f(uniform('uU'), a, b, c);
      gl.uniform3f(uniform('uV'), d, e, f);
      for (const { id } of adjustments) {
        gl.uniform1f(uniform(uniformOf(id)), plain ? 0 : photo.look[id] / 100);
      }
      const [r, g, bl] = filterMatrix(plain ? { ...photo.look, strength: 0 } : photo.look);
      gl.uniformMatrix3fv(
        uniform('uFilter'),
        false,
        new Float32Array([r[0], g[0], bl[0], r[1], g[1], bl[1], r[2], g[2], bl[2]]),
      );
      gl.uniform3f(uniform('uLift'), r[3], g[3], bl[3]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  const paint: SheetPainter['paint'] = (sheet, layout, target, plain = false) => {
    gl.viewport(0, 0, target.width, target.height);
    const [r, g, b] = sheetColors[sheet.background].rgb;
    gl.clearColor(r / 255, g / 255, b / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1i(uniform('uPhoto'), 0);
    gl.uniformMatrix3fv(
      uniform('uToClip'),
      false,
      new Float32Array(toClip(layout, sheet.sideways, target.kind)),
    );
    const across = target.kind === 'paper' ? visibleOf(layout.page).width : layout.page.width;
    const turned = target.kind === 'print' && sheet.sideways;
    gl.uniform1f(uniform('uPixel'), across / (turned ? target.height : target.width));
    const byId = new Map(sheet.photos.map((photo) => [photo.id, photo]));
    for (const slot of layout.slots) {
      const photo = byId.get(slot.photo);
      if (photo) paintSlot(slot, photo, plain);
    }
    gl.uniform1f(uniform('uHasPhoto'), 0);
    gl.uniform1f(uniform('uCorners'), 0);
    gl.uniform1f(uniform('uFrame'), 0);
    fill(colors.cut);
    for (const { x, y, width, height } of layout.cuts) {
      box({ x: x + width / 2, y: y + height / 2, width, height }, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    const caption = textures.get(CAPTION);
    if (caption) {
      const { x, y, width, height } = visibleOf(layout.page);
      gl.uniform1f(uniform('uHasPhoto'), 2);
      gl.bindTexture(gl.TEXTURE_2D, caption);
      box({ x: x + width / 2, y: y + height / 2, width, height }, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  };

  return { load, has: (id) => textures.has(id), forget, paint };
}
