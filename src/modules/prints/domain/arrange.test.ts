import {
  type Affine,
  draggedView,
  layoutOf,
  photoMatrix,
  sharpnessIn,
  type Slot,
  slotAt,
  viewIn,
} from './arrange';
import { pixelsPerMillimetre, visibleOf } from './papers';
import {
  type Arrangement,
  changePhoto,
  mirrorPhoto,
  newPhoto,
  newSheet,
  type Sheet,
  sheetPage,
  type SheetPhoto,
  toFree,
  turnPhoto,
} from './sheet';
import { MAX_PHOTOS, templates, templatesFor } from './templates';
import { paperIds } from '../data/schema';

const tall = { width: 3000, height: 4000 };
const wide = { width: 4000, height: 3000 };
const photos = (count: number) =>
  Array.from({ length: count }, (_, i) => newPhoto(`p${i}`, i % 2 ? wide : tall));
const sheetOf = (count: number, over: Partial<Sheet> = {}): Sheet => ({
  ...newSheet(photos(count), 'postcard'),
  ...over,
});
const only = (sheet: Sheet): [SheetPhoto, Slot] => {
  const [photo] = sheet.photos;
  const [slot] = layoutOf(sheet).slots;
  if (!photo || !slot) throw new Error('empty sheet');
  return [photo, slot];
};
const at = ([a, b, c, d, e, f]: Affine, x: number, y: number) => ({
  u: a * x + b * y + c,
  v: d * x + e * y + f,
});
const cornersOf = ({ width, height, frame }: Slot) => {
  const [x, y] = [width / 2 - frame, height / 2 - frame];
  return [
    [-x, -y],
    [x, -y],
    [-x, y],
    [x, y],
  ] as const;
};

describe('templates', () => {
  it('has a few for every number of photos, each covering the sheet exactly', () => {
    for (let count = 2; count <= MAX_PHOTOS; count++) {
      expect(templatesFor(count).length).toBeGreaterThanOrEqual(2);
    }
    for (const places of Object.values(templates)) {
      expect(places.reduce((sum, p) => sum + p.width * p.height, 0)).toBeCloseTo(1);
      for (const p of places) {
        expect(p.x + p.width).toBeLessThan(1.000001);
        expect(p.y + p.height).toBeLessThan(1.000001);
      }
    }
  });
});

/** How far a photo goes past the paper's edge, in pixels of the page. */
const bleedOf = ({ paper, finish }: Sheet) => 1.5 * pixelsPerMillimetre(paper, finish);

describe('one photo', () => {
  it('goes 1.5 mm past the paper on every side, on every paper and either way up', () => {
    for (const paper of paperIds) {
      for (const sideways of [false, true]) {
        const sheet = sheetOf(1, { paper, sideways });
        const page = sheetPage(sheet);
        const area = visibleOf(page);
        const [, slot] = only(sheet);

        expect(slot).toMatchObject({ x: page.width / 2, y: page.height / 2 });
        expect(slot.width).toBeCloseTo(area.width + 2 * bleedOf(sheet));
        expect(slot.height).toBeCloseTo(area.height + 2 * bleedOf(sheet));
        // Never past the page: there is nothing to draw on.
        expect(slot.width).toBeLessThan(page.width);
        expect(slot.height).toBeLessThan(page.height);
      }
    }
  });

  it('keeps nearly all of a photo of the same shape on an L', () => {
    const sheet = sheetOf(1, { paper: 'l' });
    const [photo, slot] = only(sheet);
    const { width, height } = visibleOf(sheetPage(sheet));
    const [a, b, , d, e] = photoMatrix(photo, slot);

    expect(Math.abs(a * e - b * d) * width * height).toBeGreaterThan(0.93);
  });

  it('fills exactly the space inside a white border', () => {
    const sheet = sheetOf(1, { finish: 'border' });
    const { width, height } = sheetPage(sheet);

    expect(only(sheet)[1]).toMatchObject({ width, height });
  });
});

describe('a collage', () => {
  it('keeps the same gap everywhere and the edge around it', () => {
    const sheet = sheetOf(4, {
      gap: 0.02,
      edge: 0.05,
      arrangement: { kind: 'template', id: '4-grid' },
    });
    const { slots, page } = layoutOf(sheet);
    const area = visibleOf(page);
    const [a, b, c] = slots;
    if (!a || !b || !c) throw new Error('missing slots');

    expect(a.x - a.width / 2 - area.x).toBeCloseTo(0.05 * area.width);
    expect(a.y - a.height / 2 - area.y).toBeCloseTo(0.05 * area.width);
    expect(b.x - b.width / 2 - (a.x + a.width / 2)).toBeCloseTo(0.02 * area.width);
    expect(c.y - c.height / 2 - (a.y + a.height / 2)).toBeCloseTo(0.02 * area.width);
  });

  it('goes past the paper on the outside only when there is no edge', () => {
    const sheet = sheetOf(2, {
      gap: 0,
      edge: 0,
      arrangement: { kind: 'template', id: '2-rows' },
    });
    const { slots, page } = layoutOf(sheet);
    const area = visibleOf(page);
    const bleed = bleedOf(sheet);
    const [top, bottom] = slots;
    if (!top || !bottom) throw new Error('missing slots');

    expect(top.width).toBeCloseTo(area.width + 2 * bleed);
    expect(top.y - top.height / 2).toBeCloseTo(area.y - bleed);
    expect(top.y + top.height / 2).toBeCloseTo(page.height / 2);
    expect(bottom.y + bottom.height / 2).toBeCloseTo(area.y + area.height + bleed);
  });
});

describe('a photo in its place', () => {
  const edits: [string, (photo: SheetPhoto) => SheetPhoto][] = [
    ['as it is', (photo) => photo],
    ['turned', turnPhoto],
    ['tilted', (photo) => ({ ...photo, tilt: 17 })],
    [
      'mirrored, turned twice and tilted',
      (photo) => ({ ...mirrorPhoto(turnPhoto(turnPhoto(photo))), tilt: -30 }),
    ],
    ['dragged far out', (photo) => ({ ...photo, tilt: 8, view: { zoom: 3, x: 5, y: -5 } })],
  ];

  it.each(edits)('always fills it: %s', (_, edit) => {
    for (const id of templatesFor(5)) {
      const sheet = sheetOf(5, { arrangement: { kind: 'template', id } });
      sheet.photos = sheet.photos.map(edit);
      for (const [i, slot] of layoutOf(sheet).slots.entries()) {
        const photo = sheet.photos[i];
        if (!photo) throw new Error('missing photo');
        for (const [x, y] of cornersOf(slot)) {
          const { u, v } = at(photoMatrix(photo, slot), x, y);
          expect(Math.min(u, v)).toBeGreaterThan(-1e-6);
          expect(Math.max(u, v)).toBeLessThan(1 + 1e-6);
        }
      }
    }
  });

  it('turns clockwise, mirrored or not', () => {
    // The point of the file seen at the middle of the top edge.
    const topOf = (photo: SheetPhoto) => {
      const [, slot] = only({ ...sheetOf(1), photos: [photo] });
      return at(photoMatrix(photo, slot), 0, -slot.height / 2);
    };
    const photo = newPhoto('p0', { width: 1000, height: 1000 });

    expect(topOf(photo).v).toBeCloseTo(0);
    // What was on the left is on top now.
    expect(topOf(turnPhoto(photo)).u).toBeCloseTo(0);
    expect(topOf(turnPhoto(mirrorPhoto(photo))).u).toBeCloseTo(1);
    expect(topOf(turnPhoto(turnPhoto(photo))).v).toBeCloseTo(1);
  });

  it('keeps its proportions', () => {
    const [photo, slot] = only(sheetOf(1));
    const matrix = photoMatrix({ ...photo, tilt: 11 }, slot);
    const step = (x: number, y: number) => {
      const from = at(matrix, 0, 0);
      const to = at(matrix, x, y);
      return Math.hypot((to.u - from.u) * tall.width, (to.v - from.v) * tall.height);
    };

    expect(step(100, 0)).toBeCloseTo(step(0, 100));
  });

  it.each([
    [0, 0],
    [0, 20],
    [90, 0],
    [35, -12],
  ])('follows the finger in a slot at %d° with a tilt of %d°', (angle, tilt) => {
    const [first, flat] = only(sheetOf(1));
    const photo: SheetPhoto = { ...first, tilt, view: { zoom: 3, x: 0.5, y: 0.5 } };
    const slot: Slot = { ...flat, width: 600, height: 600, angle };
    const lean = (angle * Math.PI) / 180;
    // What was in the middle has moved by 40, 25 on the page: into the slot's own directions.
    const x = 40 * Math.cos(lean) + 25 * Math.sin(lean);
    const y = -40 * Math.sin(lean) + 25 * Math.cos(lean);
    const before = at(photoMatrix(photo, slot), 0, 0);
    const after = at(photoMatrix({ ...photo, view: draggedView(photo, slot, 40, 25) }, slot), x, y);

    expect(after.u).toBeCloseTo(before.u);
    expect(after.v).toBeCloseTo(before.v);
  });

  it('knows when a photo is too small for its place', () => {
    const small = sheetOf(1);
    small.photos = [newPhoto('p0', { width: 500, height: 700 })];

    expect(sharpnessIn(...only(small))).toBeLessThan(0.5);
    expect(sharpnessIn(...only(sheetOf(1)))).toBeGreaterThan(1);
    expect(viewIn(...only(small)).zoom).toBe(1);
  });
});

describe('ID photos', () => {
  const idSheet = (size: '35x45' | '50x50', over: Partial<Sheet> = {}) =>
    sheetOf(1, { arrangement: { kind: 'id', size, photo: 'p0' }, ...over });

  it('come out at their real size, although a borderless print is enlarged', () => {
    const { slots, page } = layoutOf(idSheet('35x45'));
    const perMillimetre = visibleOf(page).width / 100;

    expect(slots).toHaveLength(8);
    expect(slots[0]?.width).toBeDefined();
    expect((slots[0]?.width ?? 0) / perMillimetre).toBeCloseTo(35, 0);
    expect((slots[0]?.height ?? 0) / perMillimetre).toBeCloseTo(45, 0);
  });

  it.each([
    ['postcard', '35x45', 8],
    ['postcard', '50x50', 2],
    ['l', '35x45', 4],
    ['card', '35x45', 2],
    ['card', '50x50', 1],
  ] as const)('on %s: %s fits %d times', (paper, size, count) => {
    expect(layoutOf(idSheet(size, { paper })).slots).toHaveLength(count);
  });

  it('stay on the paper, with their cut lines, on every paper and either way up', () => {
    for (const paper of paperIds) {
      for (const sideways of [false, true]) {
        for (const finish of ['borderless', 'border'] as const) {
          const { slots, cuts, page } = layoutOf(idSheet('35x45', { paper, sideways, finish }));
          const area = visibleOf(page);
          expect(slots.length).toBeGreaterThan(0);
          for (const line of cuts) {
            expect(line.x).toBeGreaterThanOrEqual(area.x);
            expect(line.y).toBeGreaterThanOrEqual(area.y);
            expect(line.x + line.width).toBeLessThanOrEqual(area.x + area.width);
            expect(line.y + line.height).toBeLessThanOrEqual(area.y + area.height);
          }
        }
      }
    }
  });
});

describe('free placement', () => {
  it('shows each whole photo, and the finger finds the one in front', () => {
    const sheet = toFree(sheetOf(3));
    const layout = layoutOf(sheet);
    expect(layout.slots).toHaveLength(3);
    for (const slot of layout.slots) {
      const photo = sheet.photos.find(({ id }) => id === slot.photo);
      const shape = (slot.width - 2 * slot.frame) / (slot.height - 2 * slot.frame);
      expect(shape).toBeCloseTo((photo?.width ?? 0) / (photo?.height ?? 1));
    }

    const stacked = {
      ...sheet,
      photos: sheet.photos.map((photo) => ({
        ...photo,
        place: { ...photo.place, x: 0.5, y: 0.5, level: photo.id === 'p1' ? 9 : 0 },
      })),
    };
    const { page } = layout;
    expect(slotAt(layoutOf(stacked), page.width / 2, page.height / 2)?.photo).toBe('p1');
    expect(slotAt(layoutOf(stacked), 1, 1)).toBeUndefined();
  });

  it('finds a turned photo by its real corners', () => {
    const sheet = changePhoto(toFree(sheetOf(1)), 'p0', (photo) => ({
      ...photo,
      place: { x: 0.5, y: 0.5, size: 0.5, angle: 45, level: 0 },
    }));
    const layout = layoutOf(sheet);
    const [slot] = layout.slots;
    if (!slot) throw new Error('missing slot');

    // Inside the upright rectangle, but the turned photo is not there.
    expect(slotAt(layout, slot.x + slot.width * 0.48, slot.y - slot.height * 0.48)).toBeUndefined();
  });
});

it('repeats one photo, sharing the longer side', () => {
  const twice: Arrangement = { kind: 'repeat', count: 2, photo: 'p0' };
  const [upright] = layoutOf(sheetOf(1, { arrangement: twice, sideways: false })).slots;
  const [lying] = layoutOf(sheetOf(1, { arrangement: twice, sideways: true })).slots;

  expect((upright?.width ?? 0) > (upright?.height ?? 0)).toBe(true);
  expect((lying?.width ?? 0) > (lying?.height ?? 0)).toBe(false);
  expect(layoutOf(sheetOf(1, { arrangement: { ...twice, count: 9 } })).slots).toHaveLength(9);
});
