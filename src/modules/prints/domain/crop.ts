// Which part of a photo is seen in the place it has to cover.
import type { Page } from './papers';

export type Photo = { width: number; height: number };

/** `x` and `y`: the point of the photo (0..1) in the middle of the page. `zoom` 1 just covers it. */
export type CropView = { zoom: number; x: number; y: number };

export const MAX_ZOOM = 8;
export const centered: CropView = { zoom: 1, x: 0.5, y: 0.5 };

/** Photo pixels for one pixel of the page. */
export const photoPerPage = (photo: Photo, page: Page, zoom: number) => {
  return Math.min(photo.width / page.width, photo.height / page.height) / zoom;
};

const within = (value: number, low: number, high: number) => {
  return Math.min(Math.max(value, low), high);
};

/** The nearest view that leaves no part of the page empty. */
export function clampView(view: CropView, photo: Photo, page: Page): CropView {
  const zoom = within(view.zoom, 1, MAX_ZOOM);
  const ratio = photoPerPage(photo, page, zoom);
  // Never past the middle: rounding could make half a page a hair more than half the photo.
  const halfWidth = Math.min((page.width * ratio) / photo.width / 2, 0.5);
  const halfHeight = Math.min((page.height * ratio) / photo.height / 2, 0.5);
  return {
    zoom,
    x: within(view.x, halfWidth, 1 - halfWidth),
    y: within(view.y, halfHeight, 1 - halfHeight),
  };
}
