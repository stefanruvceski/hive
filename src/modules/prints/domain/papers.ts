import type { Finish, PaperId } from '../data/schema';

type Size = { width: number; height: number };

type Paper = {
  label: string;
  /** What the printer calls it (`media-ready`). */
  media: string;
  /** Hundredths of a millimetre, as the printer counts. */
  size: Size;
  /** The printer's own white border on each side, in the same unit. */
  border: { x: number; y: number };
  /**
   * What a borderless print loses on each side, in the same unit: the printer enlarges the picture
   * past the paper's edge, and the tear-off strips take the rest. Measured from a photo of one
   * print, about 0.5 mm accurate.
   */
  lost: { x: number; y: number };
  /** False until one has come out of a real printer: `lost` is then the postcard's. */
  tried: boolean;
};

export const papers = {
  postcard: {
    label: 'Postcard, 100 × 148 mm',
    media: 'jpn_hagaki_100x148mm',
    size: { width: 10000, height: 14800 },
    border: { x: 250, y: 370 },
    lost: { x: 350, y: 465 },
    tried: true,
  },
  l: {
    label: 'L, 89 × 119 mm',
    media: 'om_dsc-photo_89x119mm',
    size: { width: 8900, height: 11900 },
    border: { x: 250, y: 340 },
    lost: { x: 395, y: 510 },
    tried: true,
  },
  card: {
    label: 'Card, 54 × 86 mm',
    media: 'om_card_54x86mm',
    size: { width: 5400, height: 8600 },
    border: { x: 250, y: 640 },
    lost: { x: 350, y: 465 },
    tried: false,
  },
} as const satisfies Record<PaperId, Paper>;

export const isPaperId = (value: unknown): value is PaperId =>
  typeof value === 'string' && Object.hasOwn(papers, value);

export const paperOfMedia = (media: unknown): PaperId | null =>
  Object.keys(papers)
    .filter(isPaperId)
    .find((id) => papers[id].media === media) ?? null;

/** What to ask for as `media-col` margins: the only two pairs the printer offers for a paper. */
export const pageMargins = (id: PaperId, finish: Finish) =>
  finish === 'border' ? papers[id].border : { x: 0, y: 0 };

const DOTS_PER_UNIT = 300 / 2540;
const dots = (units: number) => Math.round(units * DOTS_PER_UNIT);

/** The picture to send, upright, in pixels. */
export type Page = Size & {
  /** Pixels on each side that do not end up on the paper. */
  lost: { x: number; y: number };
};

/** With a border the printer fits the picture inside it, so the picture has that area's shape. */
export function pageFor(id: PaperId, finish: Finish): Page {
  const { size, border, lost } = papers[id];
  return finish === 'borderless'
    ? {
        width: dots(size.width),
        height: dots(size.height),
        lost: { x: dots(lost.x), y: dots(lost.y) },
      }
    : {
        width: dots(size.width - 2 * border.x),
        height: dots(size.height - 2 * border.y),
        lost: { x: 0, y: 0 },
      };
}

/** What stays on the paper, in pixels of the page. */
export const visibleOf = ({ width, height, lost }: Page) => ({
  x: lost.x,
  y: lost.y,
  width: width - 2 * lost.x,
  height: height - 2 * lost.y,
});

/**
 * Pixels of the page for one millimetre on the paper. Not the 11.8 of 300 dpi: a borderless print is
 * enlarged, and an ID photo has to come out at its real size.
 */
export function pixelsPerMillimetre(id: PaperId, finish: Finish): number {
  const { width, height } = visibleOf(pageFor(id, finish));
  const { size } = papers[id];
  const { x, y } = pageMargins(id, finish);
  return (width / (size.width - 2 * x) + height / (size.height - 2 * y)) * 50;
}

/** The same page lying on its side, for a wide photo. */
export const turned = ({ width, height, lost }: Page): Page => ({
  width: height,
  height: width,
  lost: { x: lost.y, y: lost.x },
});
