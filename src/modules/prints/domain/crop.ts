// Which part of a photo is printed. The picture is sent a little larger than the paper (`Page.lost`),
// so the frame on screen shows only what stays, while the crop always covers the whole page.
// Worklets: the crop follows the fingers on the UI thread.
import type { Page } from './papers';

export type Photo = { width: number; height: number };

/** `x` and `y`: the point of the photo (0..1) in the middle of the page. `zoom` 1 just covers it. */
export type CropView = { zoom: number; x: number; y: number };

export const MAX_ZOOM = 8;
export const centered: CropView = { zoom: 1, x: 0.5, y: 0.5 };

/** Photo pixels for one pixel of the page. */
export const photoPerPage = (photo: Photo, page: Page, zoom: number) => {
  'worklet';
  return Math.min(photo.width / page.width, photo.height / page.height) / zoom;
};

const within = (value: number, low: number, high: number) => {
  'worklet';
  return Math.min(Math.max(value, low), high);
};

/** The nearest view that leaves no part of the page empty. */
export function clampView(view: CropView, photo: Photo, page: Page): CropView {
  'worklet';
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

/** The view after dragging the photo by `dx`, `dy` screen points in a frame `frameWidth` wide. */
export function panned(
  view: CropView,
  dx: number,
  dy: number,
  photo: Photo,
  page: Page,
  frameWidth: number,
): CropView {
  'worklet';
  const perPoint =
    ((page.width - 2 * page.lost.x) / frameWidth) * photoPerPage(photo, page, view.zoom);
  return clampView(
    {
      zoom: view.zoom,
      x: view.x - (dx * perPoint) / photo.width,
      y: view.y - (dy * perPoint) / photo.height,
    },
    photo,
    page,
  );
}

/** Where the whole photo goes so the frame (`frameWidth` wide) shows what stays on the paper. */
export function photoLayout(view: CropView, photo: Photo, page: Page, frameWidth: number) {
  'worklet';
  const pointsPerPage = frameWidth / (page.width - 2 * page.lost.x);
  const scale = pointsPerPage / photoPerPage(photo, page, view.zoom);
  const frameHeight = (page.height - 2 * page.lost.y) * pointsPerPage;
  const width = photo.width * scale;
  const height = photo.height * scale;
  return {
    width,
    height,
    left: frameWidth / 2 - view.x * width,
    top: frameHeight / 2 - view.y * height,
  };
}

/** The part of the photo to send, in whole pixels inside it. */
export function cropRect(view: CropView, photo: Photo, page: Page) {
  const { zoom, x, y } = clampView(view, photo, page);
  const ratio = photoPerPage(photo, page, zoom);
  const width = Math.max(1, Math.min(Math.round(page.width * ratio), photo.width));
  const height = Math.max(1, Math.min(Math.round(page.height * ratio), photo.height));
  return {
    originX: within(Math.round(x * photo.width - width / 2), 0, photo.width - width),
    originY: within(Math.round(y * photo.height - height / 2), 0, photo.height - height),
    width,
    height,
  };
}

/** Below about 150 dots per inch a print looks soft. */
export const isTooSmall = (view: CropView, photo: Photo, page: Page) => {
  'worklet';
  return photoPerPage(photo, page, view.zoom) < 0.5;
};
