// A sheet: everything that decides what the paper looks like, as plain data. Each edit gives a new
// sheet, so undo is simply the one before.
import { centered, type CropView, type Photo } from './crop';
import { keysOf } from './keys';
import { type Look, plainLook } from './looks';
import { type Page, pageFor, turned as turnedPage, visibleOf } from './papers';
import { MAX_PHOTOS, type Place, type TemplateId, templates, templatesFor } from './templates';
import type { Finish, PaperId } from '../data/schema';

export type Turns = 0 | 1 | 2 | 3;

/** Where a photo lies when they are placed freely: its middle and width as shares of the sheet. */
export type FreePlace = { x: number; y: number; size: number; angle: number; level: number };

export type SheetPhoto = Photo & {
  id: string;
  /** What is seen of it, after turning and mirroring. */
  view: CropView;
  /** Quarter turns clockwise. */
  turns: Turns;
  mirrored: boolean;
  /** Straighten: degrees clockwise. */
  tilt: number;
  look: Look;
  place: FreePlace;
};

export const repeatCounts = [2, 4, 9] as const;
export type RepeatCount = (typeof repeatCounts)[number];

/** Millimetres, the photo upright. */
export const idSizes = {
  '35x45': { label: '35 × 45 mm', width: 35, height: 45 },
  '50x50': { label: '50 × 50 mm', width: 50, height: 50 },
} as const;
export type IdSize = keyof typeof idSizes;
export const idSizeIds = keysOf(idSizes);

export type Arrangement =
  | { kind: 'template'; id: TemplateId }
  | { kind: 'repeat'; count: RepeatCount; photo: string }
  | { kind: 'id'; size: IdSize; photo: string }
  | { kind: 'free' };

export const captionPlaces = ['top', 'middle', 'bottom'] as const;
export type Caption = {
  text: string;
  /** Height of a letter as a share of the sheet's shorter side. */
  size: number;
  ink: SheetColor;
  place: (typeof captionPlaces)[number];
};

/** On paper these are ink, not the app's theme, so they are the same in light and dark. */
export const sheetColors = {
  white: { label: 'White', rgb: [255, 255, 255] },
  cream: { label: 'Cream', rgb: [250, 243, 226] },
  grey: { label: 'Grey', rgb: [203, 208, 214] },
  black: { label: 'Black', rgb: [17, 17, 17] },
  red: { label: 'Red', rgb: [190, 42, 52] },
  yellow: { label: 'Yellow', rgb: [245, 200, 66] },
  green: { label: 'Green', rgb: [52, 105, 84] },
  blue: { label: 'Blue', rgb: [38, 78, 134] },
  pink: { label: 'Pink', rgb: [243, 196, 207] },
} as const satisfies Record<string, { label: string; rgb: readonly [number, number, number] }>;
export type SheetColor = keyof typeof sheetColors;
export const sheetColorIds = keysOf(sheetColors);

export type Sheet = {
  paper: PaperId;
  finish: Finish;
  sideways: boolean;
  photos: SheetPhoto[];
  arrangement: Arrangement;
  /** Shares of the sheet's shorter side. */
  gap: number;
  edge: number;
  corners: number;
  background: SheetColor;
  caption: Caption | null;
};

export const limits = { gap: 0.08, edge: 0.12, corners: 0.12, tilt: 30, freeSize: 3 } as const;

export const sheetPage = ({ paper, finish, sideways }: Sheet): Page => {
  const upright = pageFor(paper, finish);
  return sideways ? turnedPage(upright) : upright;
};

/** The photo's size once it is turned. */
export const uprightSize = ({ width, height, turns }: SheetPhoto): Photo =>
  turns % 2 === 0 ? { width, height } : { width: height, height: width };

export const newPhoto = (id: string, { width, height }: Photo): SheetPhoto => ({
  id,
  width,
  height,
  view: centered,
  turns: 0,
  mirrored: false,
  tilt: 0,
  look: plainLook,
  place: { x: 0.5, y: 0.5, size: 0.6, angle: 0, level: 0 },
});

/** The first template for this many photos; one photo fills the sheet. */
const defaultArrangement = (photos: number): Arrangement => ({
  kind: 'template',
  id: templatesFor(photos)[0] ?? 'one',
});

export function newSheet(photos: SheetPhoto[], paper: PaperId): Sheet {
  const [first] = photos;
  const several = photos.length > 1;
  return {
    paper,
    finish: 'borderless',
    sideways: !several && first !== undefined && first.width > first.height,
    photos,
    arrangement: defaultArrangement(photos.length),
    gap: several ? 0.02 : 0,
    edge: several ? 0.03 : 0,
    corners: 0,
    background: 'white',
    caption: null,
  };
}

/** Keeps the arrangement when it still fits this many photos. */
function rearranged(sheet: Sheet, photos: SheetPhoto[]): Sheet {
  const { arrangement } = sheet;
  const fits =
    arrangement.kind === 'free' ||
    (arrangement.kind === 'template'
      ? templates[arrangement.id].length === photos.length
      : photos.some(({ id }) => id === arrangement.photo));
  return {
    ...sheet,
    photos,
    arrangement: fits ? arrangement : defaultArrangement(photos.length),
  };
}

export const addPhotos = (sheet: Sheet, added: SheetPhoto[]): Sheet => {
  const top = Math.max(0, ...sheet.photos.map(({ place }) => place.level));
  const placed = added.map((photo, i) => ({
    ...photo,
    place: { ...photo.place, level: top + i + 1 },
  }));
  return rearranged(sheet, [...sheet.photos, ...placed].slice(0, MAX_PHOTOS));
};

/** The last photo stays: an empty sheet is a new print. */
export const removePhoto = (sheet: Sheet, id: string): Sheet =>
  sheet.photos.length <= 1
    ? sheet
    : rearranged(
        sheet,
        sheet.photos.filter((photo) => photo.id !== id),
      );

export const changePhoto = (
  sheet: Sheet,
  id: string,
  change: (photo: SheetPhoto) => SheetPhoto,
): Sheet => ({
  ...sheet,
  photos: sheet.photos.map((photo) => (photo.id === id ? change(photo) : photo)),
});

/** Another photo in the same place, seen from the start and without the old one's looks. */
export function replacePhoto(sheet: Sheet, id: string, next: Photo & { id: string }): Sheet {
  const { arrangement } = sheet;
  return {
    ...changePhoto(sheet, id, ({ place }) => ({ ...newPhoto(next.id, next), place })),
    arrangement:
      'photo' in arrangement && arrangement.photo === id
        ? { ...arrangement, photo: next.id }
        : arrangement,
  };
}

/** Two photos trade places; each keeps its own look, and is fitted into its new place. */
export function swapPhotos(sheet: Sheet, a: string, b: string): Sheet {
  const first = sheet.photos.find(({ id }) => id === a);
  const second = sheet.photos.find(({ id }) => id === b);
  if (!first || !second) return sheet;
  const into = (photo: SheetPhoto, other: SheetPhoto) => ({
    ...photo,
    view: centered,
    place: other.place,
  });
  return {
    ...sheet,
    photos: sheet.photos.map((photo) =>
      photo.id === a ? into(second, first) : photo.id === b ? into(first, second) : photo,
    ),
  };
}

/** A quarter clockwise as it is seen: on a mirrored photo that is the other way round in its file. */
export const turnPhoto = (photo: SheetPhoto): SheetPhoto => ({
  ...photo,
  turns: (photo.mirrored ? ([3, 0, 1, 2] as const) : ([1, 2, 3, 0] as const))[photo.turns],
  // The same point of the photo stays in the middle.
  view: { ...photo.view, x: 1 - photo.view.y, y: photo.view.x },
});

export const mirrorPhoto = (photo: SheetPhoto): SheetPhoto => ({
  ...photo,
  mirrored: !photo.mirrored,
  tilt: -photo.tilt,
  view: { ...photo.view, x: 1 - photo.view.x },
});

/** Everything done to the photo itself is undone; where it lies stays. */
export const resetPhoto = (photo: SheetPhoto): SheetPhoto => ({
  ...newPhoto(photo.id, photo),
  place: photo.place,
});

export const lookForAll = (sheet: Sheet, look: Look): Sheet => ({
  ...sheet,
  photos: sheet.photos.map((photo) => ({ ...photo, look })),
});

export const toFront = (sheet: Sheet, id: string): Sheet => {
  const top = Math.max(...sheet.photos.map(({ place }) => place.level));
  return changePhoto(sheet, id, (photo) =>
    photo.place.level === top && sheet.photos.filter((p) => p.place.level === top).length === 1
      ? photo
      : { ...photo, place: { ...photo.place, level: top + 1 } },
  );
};

/** Alternating, small, and different: laid by hand, not by a ruler. */
const angles = [-5, 4, -3, 6, -6, 3, -4, 5, 2];

/** The template whose smallest place is the largest. */
function evenCells(photos: number): readonly Place[] {
  const smallest = (cells: readonly Place[]) =>
    Math.min(...cells.map(({ width, height }) => width * height));
  const [evenest] = templatesFor(photos)
    .map((id): readonly Place[] => templates[id])
    .sort((one, other) => smallest(other) - smallest(one));
  return evenest ?? templates.one;
}

/** Starts from the template the photos would have, loosened a little. */
export function toFree(sheet: Sheet): Sheet {
  if (sheet.arrangement.kind === 'free') return sheet;
  const cells = evenCells(sheet.photos.length);
  const area = visibleOf(sheetPage(sheet));
  return {
    ...sheet,
    arrangement: { kind: 'free' },
    photos: sheet.photos.map((photo, i) => {
      const cell = cells[i] ?? { x: 0, y: 0, width: 1, height: 1 };
      const { width, height } = uprightSize(photo);
      // As large as its cell allows, less a margin for the angle.
      const fitting = Math.min(
        cell.width,
        (cell.height * area.height * width) / height / area.width,
      );
      return {
        ...photo,
        view: centered,
        place: {
          x: cell.x + cell.width / 2,
          y: cell.y + cell.height / 2,
          size: fitting * 0.92,
          angle: angles[i % angles.length] ?? 0,
          level: i,
        },
      };
    }),
  };
}

export const clampPlace = (place: FreePlace): FreePlace => ({
  ...place,
  // The middle stays on the sheet, so a photo can never be lost outside it.
  x: Math.min(Math.max(place.x, 0), 1),
  y: Math.min(Math.max(place.y, 0), 1),
  size: Math.min(Math.max(place.size, 0.1), limits.freeSize),
  angle: ((((place.angle + 180) % 360) + 360) % 360) - 180,
});
