// A face that comes out of the fog, page by page: a trick for an e-reader in someone else's hands. The
// edges clear first and the face last. Every page has only the four greys of the paper, mixed from fine
// dots, so the reader has nothing left to decide. Pure; tested in ghost.test.ts.

export type Grey = { width: number; height: number; grey: Uint8Array };

/** What the photo is made to: the shape of a page with white around it. */
export const GHOST = { width: 480, height: 640 } as const;
/** Fog first, the whole photo last. */
export const GHOST_PAGES = 10;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
const smooth = (share: number) => {
  const t = Math.min(1, Math.max(0, share));
  return t * t * (3 - 2 * t);
};

/** Numbers that look random and are the same for the same seed (mulberry32). */
export function dice(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Clouds from 0 to 1: random spots, large ones and then finer ones over them. */
export function clouds(width: number, height: number, seed: number): Float32Array {
  const roll = dice(seed);
  const out = new Float32Array(width * height);
  let total = 0;
  for (const [cell, strength] of [
    [160, 1],
    [70, 0.6],
    [28, 0.3],
  ] as const) {
    const columns = Math.ceil(width / cell) + 2;
    const spots = Float32Array.from({ length: columns * (Math.ceil(height / cell) + 2) }, roll);
    total += strength;
    for (let y = 0; y < height; y += 1) {
      const row = Math.floor(y / cell);
      const down = smooth(y / cell - row);
      for (let x = 0; x < width; x += 1) {
        const column = Math.floor(x / cell);
        const along = smooth(x / cell - column);
        const at = row * columns + column;
        const top = mix(spots[at] ?? 0, spots[at + 1] ?? 0, along);
        const low = mix(spots[at + columns] ?? 0, spots[at + columns + 1] ?? 0, along);
        const i = y * width + x;
        out[i] = (out[i] ?? 0) + mix(top, low, down) * strength;
      }
    }
  }
  return out.map((value) => value / total);
}

/** Uses all of the paper's greys: a photo taken indoors is often only the middle ones. */
export function stretched(grey: Uint8Array): Uint8Array {
  const counts = new Uint32Array(256);
  for (const value of grey) counts[value] = (counts[value] ?? 0) + 1;
  const edge = grey.length * 0.01;
  const find = (from: number, step: 1 | -1) => {
    let seen = 0;
    for (let value = from; value >= 0 && value < 256; value += step) {
      seen += counts[value] ?? 0;
      if (seen > edge) return value;
    }
    return from;
  };
  const low = find(0, 1);
  const high = find(255, -1);
  // One flat color has nothing to stretch.
  if (high - low < 8) return grey;
  return grey.map((value) => Math.min(255, Math.max(0, ((value - low) * 255) / (high - low))));
}

/** The four greys of the paper, the error of each pixel passed on to the next ones (Floyd–Steinberg). */
export function toFourGreys({ width, height, grey }: Grey): Uint8Array {
  const out = new Uint8Array(grey.length);
  let here = new Float32Array(width + 2);
  let below = new Float32Array(width + 2);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const wanted = (grey[y * width + x] ?? 0) + (here[x + 1] ?? 0);
      const value = Math.min(3, Math.max(0, Math.round(wanted / 85))) * 85;
      out[y * width + x] = value;
      const error = wanted - value;
      here[x + 2] = (here[x + 2] ?? 0) + (error * 7) / 16;
      below[x] = (below[x] ?? 0) + (error * 3) / 16;
      below[x + 1] = (below[x + 1] ?? 0) + (error * 5) / 16;
      below[x + 2] = (below[x + 2] ?? 0) + error / 16;
    }
    [here, below] = [below, here.fill(0)];
  }
  return out;
}

/** Where most faces are in a photo of one person: in the middle, a little above it. */
const FACE = { x: 0.5, y: 0.42 };
/** How much later the face clears than the corners do. */
const SECRECY = 0.55;
/** How soft the edge of a cleared patch is. */
const EDGE = 0.22;

/** Each value's place among all of them, 0 to 1: with it every page clears as much as the one before. */
function ranked(values: Float32Array): Float32Array {
  const steps = 4096;
  const below = new Uint32Array(steps + 1);
  const stepOf = (value: number) => Math.min(steps - 1, Math.floor(Math.max(0, value) * steps));
  for (const value of values) below[stepOf(value) + 1] = (below[stepOf(value) + 1] ?? 0) + 1;
  for (let step = 1; step <= steps; step += 1)
    below[step] = (below[step] ?? 0) + (below[step - 1] ?? 0);
  return values.map((value) => (below[stepOf(value)] ?? 0) / values.length);
}

/**
 * The pages, from fog to face; each one only takes more of the fog away. Null where a long step before the
 * first page ends, so that the caller can let the screen draw.
 */
export function* ghostPages(photo: Grey, seed: number): Generator<Grey | null> {
  const { width, height } = photo;
  const picture = stretched(photo.grey);
  yield null;
  const fog = clouds(width, height, seed);
  yield null;
  const thick = clouds(width, height, seed + 1);
  yield null;
  const order = new Float32Array(picture.length);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const away = Math.hypot((x / width - FACE.x) * 1.5, y / height - FACE.y) / 0.75;
      const i = y * width + x;
      order[i] = mix(thick[i] ?? 0, 1 - Math.min(1, away), SECRECY);
    }
  }
  // When each point clears: 0 first, 1 last.
  const late = ranked(order);
  yield null;
  for (let page = 0; page < GHOST_PAGES; page += 1) {
    const time = mix(-EDGE, 1, page / (GHOST_PAGES - 1));
    const grey = picture.map((value, i) => {
      const clear = smooth((time - (late[i] ?? 0)) / EDGE + 1);
      // Light and uneven, like fog with a street lamp somewhere behind it.
      return mix(175 + 80 * (fog[i] ?? 0), value, clear);
    });
    yield { width, height, grey: toFourGreys({ width, height, grey }) };
  }
}
