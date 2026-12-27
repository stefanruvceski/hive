// How a sheet is divided between photos. A place is a rectangle in the sheet, as shares of it.
export type Place = { x: number; y: number; width: number; height: number };

/** `rows`: bands from top to bottom, each a height and how many photos share it. `columns`: turned. */
type Bands = readonly (readonly [size: number, photos: number])[];

function bands(list: Bands, upright: boolean): Place[] {
  const total = list.reduce((sum, [size]) => sum + size, 0);
  let start = 0;
  return list.flatMap(([size, photos]) => {
    const from = start;
    const depth = size / total;
    start += depth;
    return Array.from({ length: photos }, (_, i): Place => {
      const along = { at: i / photos, size: 1 / photos };
      return upright
        ? { x: along.at, y: from, width: along.size, height: depth }
        : { x: from, y: along.at, width: depth, height: along.size };
    });
  });
}
const rows = (...list: Bands) => bands(list, true);
const columns = (...list: Bands) => bands(list, false);

export const templates = {
  one: rows([1, 1]),
  '2-rows': rows([1, 1], [1, 1]),
  '2-columns': columns([1, 1], [1, 1]),
  '2-large-top': rows([2, 1], [1, 1]),
  '3-large-top': rows([3, 1], [2, 2]),
  '3-large-bottom': rows([2, 2], [3, 1]),
  '3-large-left': columns([3, 1], [2, 2]),
  '3-rows': rows([1, 1], [1, 1], [1, 1]),
  '4-grid': rows([1, 2], [1, 2]),
  '4-large-top': rows([2, 1], [1, 3]),
  '4-large-left': columns([2, 1], [1, 3]),
  '4-middle': rows([1, 1], [1, 2], [1, 1]),
  '5-large-top': rows([2, 1], [1, 2], [1, 2]),
  '5-large-left': columns([1, 1], [1, 4]),
  '5-two-three': rows([3, 2], [2, 3]),
  '5-middle': rows([1, 2], [1, 1], [1, 2]),
  '6-grid': rows([1, 2], [1, 2], [1, 2]),
  '6-steps': rows([3, 1], [2, 2], [2, 3]),
  '6-wide': rows([1, 3], [1, 3]),
  '7-middle': rows([1, 2], [1, 3], [1, 2]),
  '7-large-top': rows([2, 1], [1, 3], [1, 3]),
  '8-grid': rows([1, 2], [1, 2], [1, 2], [1, 2]),
  '8-middle': rows([1, 3], [1, 2], [1, 3]),
  '9-grid': rows([1, 3], [1, 3], [1, 3]),
  '9-large-top': rows([2, 1], [1, 4], [1, 4]),
} as const satisfies Record<string, Place[]>;
export type TemplateId = keyof typeof templates;

const isTemplateId = (id: string): id is TemplateId => Object.hasOwn(templates, id);
const templateIds = Object.keys(templates).filter(isTemplateId);

/** The most photos one sheet takes. */
export const MAX_PHOTOS = 9;

export const templatesFor = (photos: number): TemplateId[] =>
  templateIds.filter((id) => templates[id].length === photos);
