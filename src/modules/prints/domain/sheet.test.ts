import { changed, redone, startHistory, undone } from './history';
import {
  addPhotos,
  changePhoto,
  clampPlace,
  mirrorPhoto,
  newPhoto,
  newSheet,
  removePhoto,
  resetPhoto,
  type Sheet,
  swapPhotos,
  toFree,
  toFront,
  turnPhoto,
} from './sheet';
import { MAX_PHOTOS } from './templates';

const size = { width: 3000, height: 4000 };
const photo = (id: string) => newPhoto(id, size);
const sheetOf = (...ids: string[]) => newSheet(ids.map(photo), 'postcard');
const ids = (sheet: Sheet) => sheet.photos.map(({ id }) => id);

describe('the photos of a sheet', () => {
  it('lays a single wide photo on its side, and a collage upright', () => {
    const wide = newPhoto('a', { width: 4000, height: 3000 });

    expect(newSheet([wide], 'postcard')).toMatchObject({ sideways: true, edge: 0 });
    expect(newSheet([wide, photo('b')], 'postcard').sideways).toBe(false);
  });

  it('changes the template only when the number of photos no longer fits it', () => {
    const two: Sheet = { ...sheetOf('a', 'b'), arrangement: { kind: 'template', id: '2-columns' } };
    const three = addPhotos(two, [photo('c')]);

    expect(three.arrangement).toMatchObject({ kind: 'template' });
    expect(three.arrangement).not.toEqual(two.arrangement);
    expect(changePhoto(two, 'a', turnPhoto).arrangement).toEqual(two.arrangement);
    expect(addPhotos(toFree(two), [photo('c')]).arrangement).toEqual({ kind: 'free' });
  });

  it('takes at most nine, and never gives up the last one', () => {
    const many = Array.from({ length: 12 }, (_, i) => photo(`x${i}`));

    expect(addPhotos(sheetOf('a'), many).photos).toHaveLength(MAX_PHOTOS);
    expect(ids(removePhoto(sheetOf('a', 'b'), 'a'))).toEqual(['b']);
    expect(ids(removePhoto(sheetOf('a'), 'a'))).toEqual(['a']);
  });

  it('stops repeating a photo that was removed', () => {
    const repeated: Sheet = {
      ...sheetOf('a', 'b'),
      arrangement: { kind: 'repeat', count: 4, photo: 'a' },
    };

    expect(removePhoto(repeated, 'b').arrangement).toEqual(repeated.arrangement);
    expect(removePhoto(repeated, 'a').arrangement).toEqual({ kind: 'template', id: 'one' });
  });

  it('swaps two places, and each photo keeps its look', () => {
    const sheet = toFree(sheetOf('a', 'b', 'c'));
    const warm = changePhoto(sheet, 'a', (p) => ({ ...p, look: { ...p.look, warmth: 40 } }));
    const swapped = swapPhotos(warm, 'a', 'c');

    expect(ids(swapped)).toEqual(['c', 'b', 'a']);
    expect(swapped.photos[2]?.look.warmth).toBe(40);
    expect(swapped.photos[2]?.place).toEqual(sheet.photos[2]?.place);
    expect(swapPhotos(warm, 'a', 'gone')).toBe(warm);
  });
});

describe('one photo', () => {
  it('is back where it was after four turns or two mirrors', () => {
    const start = { ...photo('a'), view: { zoom: 2, x: 0.3, y: 0.6 }, tilt: 5 };
    const turned = [1, 2, 3, 4].reduce(turnPhoto, start);

    expect(turned.turns).toBe(0);
    expect(turned.view.x).toBeCloseTo(0.3);
    expect(turned.view.y).toBeCloseTo(0.6);
    expect(mirrorPhoto(mirrorPhoto(start)).view.x).toBeCloseTo(0.3);
    expect(mirrorPhoto(start).tilt).toBe(-5);
  });

  it('is reset without moving on the sheet', () => {
    const [placed] = toFree(sheetOf('a', 'b')).photos;
    if (!placed) throw new Error('missing photo');

    expect(resetPhoto({ ...turnPhoto(placed), tilt: 9 })).toEqual(placed);
  });
});

describe('free placement', () => {
  it('starts with photos of about the same size', () => {
    const sizes = toFree(sheetOf('a', 'b', 'c', 'd', 'e')).photos.map(({ place }) => place.size);

    expect(Math.max(...sizes) / Math.min(...sizes)).toBeLessThan(1.6);
  });

  it('brings a photo to the front, once', () => {
    const front = toFront(toFree(sheetOf('a', 'b', 'c')), 'a');
    const levels = front.photos.map(({ place }) => place.level);

    expect(levels[0]).toBeGreaterThan(Math.max(levels[1] ?? 0, levels[2] ?? 0));
    expect(toFront(front, 'a').photos).toEqual(front.photos);
  });

  it('never loses a photo off the sheet', () => {
    expect(clampPlace({ x: 4, y: -1, size: 0.001, angle: 270, level: 0 })).toEqual({
      x: 1,
      y: 0,
      size: 0.1,
      angle: -90,
      level: 0,
    });
  });
});

describe('undo and redo', () => {
  it('goes back and forth, and one slide of a slider is one step', () => {
    let history = startHistory(0);
    history = changed(history, 1);
    history = changed(history, 2);
    history = changed(history, 3, true);

    expect(undone(history).present).toBe(1);
    expect(redone(undone(history)).present).toBe(3);
    expect(undone(undone(undone(history))).present).toBe(0);
    expect(redone(history)).toEqual(history);
    expect(redone(changed(undone(history), 9)).present).toBe(9);
    expect(changed(history, 3)).toBe(history);
  });
});
