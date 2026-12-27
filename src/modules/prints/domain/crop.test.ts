import { clampView, MAX_ZOOM } from './crop';
import { pageFor } from './papers';

const page = pageFor('postcard', 'borderless');
const phonePhoto = { width: 3000, height: 4000 };

describe('clampView', () => {
  it('never leaves a part of the page empty', () => {
    expect(clampView({ zoom: 0.2, x: 9, y: -9 }, phonePhoto, page)).toMatchObject({
      zoom: 1,
      y: 0.5,
    });
    expect(clampView({ zoom: 99, x: 0, y: 0 }, phonePhoto, page).zoom).toBe(MAX_ZOOM);
    // At four times the size the page is an eighth of the photo's width to each side.
    const corner = clampView({ zoom: 4, x: 0, y: 1 }, phonePhoto, page);
    expect(corner.x).toBeCloseTo((4000 * page.width) / page.height / 4 / 3000 / 2);
    expect(corner.y).toBeCloseTo(1 - 1 / 8);
  });
});
