import {
  centered,
  clampView,
  cropRect,
  type CropView,
  isTooSmall,
  MAX_ZOOM,
  panned,
  photoLayout,
} from './crop';
import { pageFor, turned } from './papers';

const page = pageFor('postcard', 'borderless');
const phonePhoto = { width: 3000, height: 4000 };

/** The part of the photo the frame shows, worked out from the layout alone. */
function shown(view: CropView, frameWidth: number) {
  const { width, height, left, top } = photoLayout(view, phonePhoto, page, frameWidth);
  const frameHeight =
    (frameWidth * (page.height - 2 * page.lost.y)) / (page.width - 2 * page.lost.x);
  const perPoint = phonePhoto.width / width;
  expect(phonePhoto.height / height).toBeCloseTo(perPoint);
  return {
    left: -left * perPoint,
    top: -top * perPoint,
    right: (frameWidth - left) * perPoint,
    bottom: (frameHeight - top) * perPoint,
  };
}

describe('cropRect', () => {
  it('covers the page with as much of the photo as fits, in its middle', () => {
    expect(cropRect(centered, phonePhoto, page)).toEqual({
      originX: 149,
      originY: 0,
      width: 2703,
      height: 4000,
    });
  });

  it('has the shape of the page at every zoom and place', () => {
    for (const zoom of [1, 1.7, 3, MAX_ZOOM]) {
      const rect = cropRect({ zoom, x: 0.1, y: 0.95 }, phonePhoto, page);
      expect(rect.width / rect.height).toBeCloseTo(page.width / page.height, 2);
      expect(rect.originX).toBeGreaterThanOrEqual(0);
      expect(rect.originY + rect.height).toBeLessThanOrEqual(phonePhoto.height);
    }
  });

  it('stays inside a photo of a few pixels', () => {
    const rect = cropRect(centered, { width: 3, height: 2 }, page);
    expect(rect.originX + rect.width).toBeLessThanOrEqual(3);
    expect(rect.originY + rect.height).toBeLessThanOrEqual(2);
  });
});

describe('the frame on screen', () => {
  it.each([centered, { zoom: 2.5, x: 0.3, y: 0.7 }, { zoom: 6, x: 0.9, y: 0.1 }])(
    'shows what stays on the paper: the crop without its lost edges (%j)',
    (view) => {
      const rect = cropRect(view, phonePhoto, page);
      const ratio = rect.width / page.width;
      const seen = shown(clampView(view, phonePhoto, page), 320);

      expect(Math.abs(seen.left - (rect.originX + page.lost.x * ratio))).toBeLessThan(2);
      expect(Math.abs(seen.top - (rect.originY + page.lost.y * ratio))).toBeLessThan(2);
      expect(Math.abs(seen.right - (rect.originX + rect.width - page.lost.x * ratio))).toBeLessThan(
        2,
      );
      expect(
        Math.abs(seen.bottom - (rect.originY + rect.height - page.lost.y * ratio)),
      ).toBeLessThan(2);
    },
  );

  it('moves the photo with the finger', () => {
    const view = { zoom: 2, x: 0.5, y: 0.5 };
    const before = photoLayout(view, phonePhoto, page, 320);
    const after = photoLayout(panned(view, 30, -20, phonePhoto, page, 320), phonePhoto, page, 320);

    expect(after.left - before.left).toBeCloseTo(30);
    expect(after.top - before.top).toBeCloseTo(-20);
  });
});

describe('clampView', () => {
  it('never leaves a part of the page empty', () => {
    expect(clampView({ zoom: 0.2, x: 9, y: -9 }, phonePhoto, page)).toMatchObject({
      zoom: 1,
      y: 0.5,
    });
    expect(clampView({ zoom: 99, x: 0, y: 0 }, phonePhoto, page).zoom).toBe(MAX_ZOOM);
    expect(cropRect({ zoom: 4, x: 0, y: 1 }, phonePhoto, page)).toMatchObject({ originX: 0 });
  });
});

describe('isTooSmall', () => {
  it('warns about a photo that would look soft', () => {
    expect(isTooSmall(centered, phonePhoto, page)).toBe(false);
    expect(isTooSmall(centered, { width: 500, height: 700 }, page)).toBe(true);
    expect(isTooSmall(centered, { width: 1600, height: 1200 }, turned(page))).toBe(false);
  });
});
