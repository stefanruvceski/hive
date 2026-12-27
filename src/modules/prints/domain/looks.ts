// How a photo is made to look: the sliders of Adjust and the filters. Numbers only; the drawing is in
// data/sheet-shader.ts.

import { keysOf } from './keys';

/** Every slider goes from -100 to 100 and does nothing at 0. */
export const adjustments = [
  { id: 'brightness', label: 'Brightness' },
  { id: 'contrast', label: 'Contrast' },
  { id: 'highlights', label: 'Highlights' },
  { id: 'shadows', label: 'Shadows' },
  { id: 'saturation', label: 'Color' },
  { id: 'warmth', label: 'Warmth' },
  // One-sided: a photo is never made less sharp, and a vignette only darkens.
  { id: 'sharpness', label: 'Sharpness', min: 0 },
  { id: 'vignette', label: 'Vignette', min: 0 },
] as const satisfies readonly { id: string; label: string; min?: number }[];
export type AdjustmentId = (typeof adjustments)[number]['id'];

/** Three rows of red, green, blue and a constant: what each new channel is made of. */
export type ColorMatrix = readonly [
  readonly [number, number, number, number],
  readonly [number, number, number, number],
  readonly [number, number, number, number],
];

const identity: ColorMatrix = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
];

/** `saturation` 0 is grey, 1 leaves the colors; then each channel is scaled and lifted. */
function graded(
  saturation: number,
  scale: readonly [number, number, number],
  lift: readonly [number, number, number],
): ColorMatrix {
  const grey = [0.2126, 0.7152, 0.0722] as const;
  const row = (channel: 0 | 1 | 2): readonly [number, number, number, number] => {
    const own = (from: 0 | 1 | 2) =>
      ((1 - saturation) * grey[from] + (from === channel ? saturation : 0)) * scale[channel];
    return [own(0), own(1), own(2), lift[channel]];
  };
  return [row(0), row(1), row(2)];
}

export const filters = {
  original: { label: 'Original', matrix: identity },
  vivid: { label: 'Vivid', matrix: graded(1.35, [1.08, 1.08, 1.08], [-0.04, -0.04, -0.04]) },
  warm: { label: 'Warm', matrix: graded(1.08, [1.09, 1.01, 0.88], [0.015, 0.005, 0]) },
  cool: { label: 'Cool', matrix: graded(1.02, [0.92, 1, 1.09], [0, 0.005, 0.015]) },
  fade: { label: 'Fade', matrix: graded(0.78, [0.84, 0.84, 0.82], [0.1, 0.1, 0.11]) },
  film: { label: 'Film', matrix: graded(0.92, [1.04, 0.98, 0.86], [0.02, 0.03, 0.07]) },
  sepia: { label: 'Sepia', matrix: graded(0, [1.08, 0.93, 0.74], [0.03, 0.015, 0]) },
  mono: { label: 'B&W', matrix: graded(0, [1, 1, 1], [0, 0, 0]) },
  noir: { label: 'Noir', matrix: graded(0, [1.35, 1.35, 1.35], [-0.17, -0.17, -0.17]) },
} as const satisfies Record<string, { label: string; matrix: ColorMatrix }>;
export type FilterId = keyof typeof filters;
export const filterIds = keysOf(filters);

export type Look = Record<AdjustmentId, number> & { filter: FilterId; strength: number };

export const plainLook: Look = {
  brightness: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  saturation: 0,
  warmth: 0,
  sharpness: 0,
  vignette: 0,
  filter: 'original',
  strength: 100,
};

/** The filter's matrix, mixed with doing nothing by its strength. */
export function filterMatrix({ filter, strength }: Look): ColorMatrix {
  const { matrix } = filters[filter];
  const share = Math.min(Math.max(strength, 0), 100) / 100;
  const mix = (row: 0 | 1 | 2): readonly [number, number, number, number] => {
    const at = (column: 0 | 1 | 2 | 3) =>
      identity[row][column] * (1 - share) + matrix[row][column] * share;
    return [at(0), at(1), at(2), at(3)];
  };
  return [mix(0), mix(1), mix(2)];
}

const limited = (value: number, limit: number) =>
  Math.round(Math.min(Math.max(value, -limit), limit));

/**
 * What Auto suggests for a photo, from a small copy of it (RGBA bytes): spread the tones over the
 * whole range, bring the middle to the middle, a little more color for a dull one. Careful on
 * purpose: a photo that is fine stays as it is.
 */
export function autoLook(pixels: Uint8Array): Partial<Look> {
  const tones: number[] = [];
  let color = 0;
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const [r = 0, g = 0, b = 0] = pixels.subarray(i, i + 3);
    tones.push((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255);
    color += (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
  }
  if (tones.length === 0) return {};
  tones.sort((a, b) => a - b);
  const at = (share: number) => tones[Math.floor(share * (tones.length - 1))] ?? 0;
  const [dark, middle, light] = [at(0.02), at(0.5), at(0.98)];
  const spread = light - dark;
  // One flat tone (a wall, a black picture) has nothing to correct.
  if (spread < 0.05) return {};
  const color01 = color / tones.length;
  return {
    brightness: limited((0.47 - middle) * 110, 35),
    contrast: limited((0.92 - spread) * 70, 30),
    shadows: limited((0.1 - dark) * (middle < 0.4 ? 160 : 40), 25),
    highlights: limited((0.96 - light) * (middle > 0.6 ? 200 : 40), 20),
    saturation: limited((0.28 - color01) * (color01 < 0.03 ? 0 : 70), 18),
  };
}
