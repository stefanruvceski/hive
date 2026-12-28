// Where everything goes on the page, in its pixels: one answer for the screen, the finger and the
// printer.
import { clampView, type CropView, photoPerPage } from './crop';
import { type Page, pixelsPerMillimetre, visibleOf } from './papers';
import { idSizes, type Sheet, sheetPage, type SheetPhoto, uprightSize } from './sheet';
import { type Place, templates } from './templates';

/** A photo's place: a rectangle around its middle, turned clockwise by `angle` degrees. */
export type Slot = {
  photo: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  corners: number;
  /** A white frame around the photo, inside the rectangle (free placement). */
  frame: number;
};
export type Line = { x: number; y: number; width: number; height: number };
export type Layout = { page: Page; slots: Slot[]; cuts: Line[] };

const shortSide = ({ width, height }: { width: number; height: number }) => Math.min(width, height);

/**
 * How far a photo at the edge of the paper goes past it, so that no white line is left when a sheet
 * goes in a little askew. The rest of what the printer cuts off stays empty: a photo drawn to the
 * end of the page would lose all of it.
 */
const BLEED_MM = 1.5;

/** The cell inside the edge, with half the gap taken off where it meets another one. */
function cellSlot(sheet: Sheet, page: Page, cell: Place, photo: string): Slot {
  const area = visibleOf(page);
  const unit = shortSide(area);
  const edge = sheet.edge * unit;
  const gap = (sheet.gap * unit) / 2;
  const room = { width: area.width - 2 * edge, height: area.height - 2 * edge };
  // Rounding in thirds must not count as "not at the edge".
  const isStart = (at: number) => at < 1e-6;
  const isEnd = (at: number) => at > 1 - 1e-6;
  const bleed = edge === 0 ? BLEED_MM * pixelsPerMillimetre(sheet.paper, sheet.finish) : 0;
  // Inside a white border the page ends where the photo does.
  const past = { x: Math.min(bleed, page.lost.x), y: Math.min(bleed, page.lost.y) };
  const span = (from: number, size: number, start: number, length: number, over: number) => {
    const low = start + from * length + (isStart(from) ? -over : gap);
    const high = start + (from + size) * length + (isEnd(from + size) ? over : -gap);
    return { middle: (low + high) / 2, size: Math.max(1, high - low) };
  };
  const across = span(cell.x, cell.width, area.x + edge, room.width, past.x);
  const down = span(cell.y, cell.height, area.y + edge, room.height, past.y);
  return {
    photo,
    x: across.middle,
    y: down.middle,
    width: across.size,
    height: down.size,
    angle: 0,
    corners: Math.min(
      sheet.corners * unit,
      shortSide({ width: across.size, height: down.size }) / 2,
    ),
    frame: 0,
  };
}

const grid = (columns: number, rows: number): Place[] =>
  Array.from({ length: columns * rows }, (_, i) => ({
    x: (i % columns) / columns,
    y: Math.floor(i / columns) / rows,
    width: 1 / columns,
    height: 1 / rows,
  }));

const repeats = { 2: [1, 2], 4: [2, 2], 9: [3, 3] } as const;

/** Kept free along the paper's edge: how much is cut off there is known to about half of it. */
const ID_MARGIN_MM = 2;
const CUT_LINE_MM = 0.15;
const CUT_MARK_MM = 1.5;

/** As many as fit at their exact size, standing or lying, with a line to cut along. */
function idLayout(sheet: Sheet, page: Page, size: keyof typeof idSizes, photo: string): Layout {
  const scale = pixelsPerMillimetre(sheet.paper, sheet.finish);
  const area = visibleOf(page);
  const { width, height } = idSizes[size];
  // A fiftieth of a photo short still fits: the scale is measured, not exact.
  const times = (length: number, one: number) =>
    Math.floor((length / scale - 2 * ID_MARGIN_MM) / one + 0.02);
  const fit = (w: number, h: number) => ({
    columns: times(area.width, w),
    rows: times(area.height, h),
  });
  const standing = fit(width, height);
  const lying = fit(height, width);
  const lie = lying.columns * lying.rows > standing.columns * standing.rows;
  const { columns, rows } = lie ? lying : standing;
  const cell = {
    width: (lie ? height : width) * scale,
    height: (lie ? width : height) * scale,
  };
  const left = page.width / 2 - (columns * cell.width) / 2;
  const top = page.height / 2 - (rows * cell.height) / 2;
  const slots = grid(columns, rows).map((_, i): Slot => ({
    photo,
    x: left + ((i % columns) + 0.5) * cell.width,
    y: top + (Math.floor(i / columns) + 0.5) * cell.height,
    width: width * scale,
    height: height * scale,
    angle: lie ? 90 : 0,
    corners: 0,
    frame: 0,
  }));
  const line = CUT_LINE_MM * scale;
  const mark = CUT_MARK_MM * scale;
  const cuts = [
    ...Array.from({ length: columns + 1 }, (_, i) => ({
      x: left + i * cell.width - line / 2,
      y: top - mark,
      width: line,
      height: rows * cell.height + 2 * mark,
    })),
    ...Array.from({ length: rows + 1 }, (_, i) => ({
      x: left - mark,
      y: top + i * cell.height - line / 2,
      width: columns * cell.width + 2 * mark,
      height: line,
    })),
  ];
  return { page, slots, cuts };
}

function freeSlot(sheet: Sheet, page: Page, photo: SheetPhoto): Slot {
  const area = visibleOf(page);
  const unit = shortSide(area);
  const { x, y, size, angle } = photo.place;
  const shape = uprightSize(photo);
  const frame = sheet.edge * unit * size;
  const width = size * area.width;
  const height = ((width - 2 * frame) * shape.height) / shape.width + 2 * frame;
  return {
    photo: photo.id,
    x: area.x + x * area.width,
    y: area.y + y * area.height,
    width,
    height,
    angle,
    corners: Math.min(sheet.corners * unit, Math.min(width, height) / 2),
    frame,
  };
}

/** From the back to the front. */
export function layoutOf(sheet: Sheet): Layout {
  const page = sheetPage(sheet);
  const { arrangement, photos } = sheet;
  switch (arrangement.kind) {
    case 'template': {
      const cells = templates[arrangement.id];
      const slots = photos.flatMap(({ id }, i) => {
        const cell = cells[i];
        return cell ? [cellSlot(sheet, page, cell, id)] : [];
      });
      return { page, slots, cuts: [] };
    }
    case 'repeat': {
      const [columns, rows] = repeats[arrangement.count];
      // Two photos share the longer side.
      const cells = sheet.sideways ? grid(rows, columns) : grid(columns, rows);
      return {
        page,
        slots: cells.map((cell) => cellSlot(sheet, page, cell, arrangement.photo)),
        cuts: [],
      };
    }
    case 'id':
      return idLayout(sheet, page, arrangement.size, arrangement.photo);
    case 'free': {
      const slots = [...photos]
        .sort((a, b) => a.place.level - b.place.level)
        .map((photo) => freeSlot(sheet, page, photo));
      return { page, slots, cuts: [] };
    }
  }
}

const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** The place a photo has to cover, as an upright page: larger than the slot when it is tilted. */
function coverOf(photo: SheetPhoto, slot: Slot): Page {
  const width = slot.width - 2 * slot.frame;
  const height = slot.height - 2 * slot.frame;
  const cos = Math.abs(Math.cos(radians(photo.tilt)));
  const sin = Math.abs(Math.sin(radians(photo.tilt)));
  return {
    width: width * cos + height * sin,
    height: width * sin + height * cos,
    lost: { x: 0, y: 0 },
  };
}

/** What is seen of the photo in this slot: as asked for, but never past the photo's edge. */
export const viewIn = (photo: SheetPhoto, slot: Slot): CropView =>
  clampView(photo.view, uprightSize(photo), coverOf(photo, slot));

/** Photo pixels for one pixel of the page. Under 0.5 (150 dpi) the print looks soft. */
export const sharpnessIn = (photo: SheetPhoto, slot: Slot): number =>
  photoPerPage(uprightSize(photo), coverOf(photo, slot), viewIn(photo, slot).zoom);

/**
 * From a point of the slot (pixels from its middle, before the slot is turned) to the photo's file
 * (0..1 from its top left): `u = a·x + b·y + c`, `v = d·x + e·y + f`.
 */
export type Affine = readonly [a: number, b: number, c: number, d: number, e: number, f: number];

export function photoMatrix(photo: SheetPhoto, slot: Slot): Affine {
  const size = uprightSize(photo);
  const view = viewIn(photo, slot);
  const ratio = photoPerPage(size, coverOf(photo, slot), view.zoom);
  const cos = Math.cos(radians(photo.tilt)) * ratio;
  const sin = Math.sin(radians(photo.tilt)) * ratio;
  // The photo leans clockwise, so a point of the slot is looked up the other way round.
  let u: [number, number, number] = [cos / size.width, sin / size.width, view.x];
  let v: [number, number, number] = [-sin / size.height, cos / size.height, view.y];
  const flipped = ([x, y, one]: [number, number, number]): [number, number, number] => [
    -x,
    -y,
    1 - one,
  ];
  // Undone in reverse: it was turned first, and mirrored as it was seen.
  if (photo.mirrored) u = flipped(u);
  for (let i = 0; i < photo.turns; i++) [u, v] = [v, flipped(u)];
  return [...u, ...v];
}

/** The point in the slot's own directions, from its middle. */
function inSlot(slot: Slot, x: number, y: number) {
  const cos = Math.cos(radians(slot.angle));
  const sin = Math.sin(radians(slot.angle));
  const [dx, dy] = [x - slot.x, y - slot.y];
  return { x: dx * cos + dy * sin, y: -dx * sin + dy * cos };
}

/** The slot in front at a point of the page. */
export const slotAt = ({ slots }: Layout, x: number, y: number): Slot | undefined =>
  slots.findLast((slot) => {
    const point = inSlot(slot, x, y);
    return Math.abs(point.x) <= slot.width / 2 && Math.abs(point.y) <= slot.height / 2;
  });

/** The view after the finger moved by `dx`, `dy` pixels of the page. */
export function draggedView(photo: SheetPhoto, slot: Slot, dx: number, dy: number): CropView {
  const size = uprightSize(photo);
  const cover = coverOf(photo, slot);
  const view = viewIn(photo, slot);
  const ratio = photoPerPage(size, cover, view.zoom);
  const lean = radians(slot.angle + photo.tilt);
  const along = dx * Math.cos(lean) + dy * Math.sin(lean);
  const down = -dx * Math.sin(lean) + dy * Math.cos(lean);
  return clampView(
    {
      zoom: view.zoom,
      x: view.x - (along * ratio) / size.width,
      y: view.y - (down * ratio) / size.height,
    },
    size,
    cover,
  );
}

export const zoomedView = (photo: SheetPhoto, slot: Slot, by: number): CropView => {
  const view = viewIn(photo, slot);
  return clampView({ ...view, zoom: view.zoom * by }, uprightSize(photo), coverOf(photo, slot));
};
