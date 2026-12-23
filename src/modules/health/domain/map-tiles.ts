// A route on map tiles: which tiles cover it, and where its line goes. Web Mercator, 256 px tiles.
import type { RoutePoint } from './intervals-parse';

const TILE = 256;
const MAX_ZOOM = 17;

export type MapTile = { zoom: number; x: number; y: number; left: number; top: number };
export type RouteMap = {
  tiles: MapTile[];
  /** Size of a tile on the card. */
  tileSize: number;
  points: { x: number; y: number }[];
};

/** World pixels at zoom 0. */
const project = ({ lat, lng }: RoutePoint) => {
  const sin = Math.min(0.9999, Math.max(-0.9999, Math.sin((lat * Math.PI) / 180)));
  return {
    x: TILE * (0.5 + lng / 360),
    y: TILE * (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)),
  };
};

/** The route in the middle of a `width` × `height` box with `margin` around it. */
export function routeMap(
  route: readonly RoutePoint[],
  width: number,
  height: number,
  margin: number,
): RouteMap {
  const world = route.map(project);
  const xs = world.map((point) => point.x);
  const ys = world.map((point) => point.y);
  const low = { x: Math.min(...xs), y: Math.min(...ys) };
  const high = { x: Math.max(...xs), y: Math.max(...ys) };
  // Laps on a track are a few metres: the deepest zoom still shows the streets around.
  const fit = Math.min(
    (width - 2 * margin) / Math.max(high.x - low.x, 1e-9),
    (height - 2 * margin) / Math.max(high.y - low.y, 1e-9),
  );
  const scale = Math.min(fit, 2 ** MAX_ZOOM * 2);
  // Tiles are drawn between their own size and half of it, so streets stay sharp and readable.
  const zoom = Math.max(1, Math.min(MAX_ZOOM, Math.ceil(Math.log2(scale)) - 1));
  const tileSize = (TILE * scale) / 2 ** zoom;
  const middle = { x: (low.x + high.x) / 2, y: (low.y + high.y) / 2 };
  const place = (point: { x: number; y: number }) => ({
    x: width / 2 + (point.x - middle.x) * scale,
    y: height / 2 + (point.y - middle.y) * scale,
  });
  const origin = place({ x: 0, y: 0 });
  const tiles: MapTile[] = [];
  const count = 2 ** zoom;
  const first = (at: number) => Math.floor(-at / tileSize);
  for (let x = first(origin.x); origin.x + x * tileSize < width; x += 1) {
    for (let y = first(origin.y); origin.y + y * tileSize < height; y += 1) {
      if (y < 0 || y >= count) continue;
      tiles.push({
        zoom,
        x: ((x % count) + count) % count,
        y,
        left: origin.x + x * tileSize,
        top: origin.y + y * tileSize,
      });
    }
  }
  return { tiles, tileSize, points: world.map(place) };
}

export type MapStyle = 'streets' | 'satellite';

export const mapCredit: Record<MapStyle, string> = {
  streets: 'Map: Esri, HERE, Garmin, OpenStreetMap contributors',
  satellite: 'Imagery: Esri, Maxar, Earthstar Geographics',
};

const layer: Record<MapStyle, string> = {
  streets: 'Canvas/World_Dark_Gray_Base',
  satellite: 'World_Imagery',
};

export const tileUrl = ({ zoom, x, y }: MapTile, style: MapStyle): string =>
  `https://server.arcgisonline.com/ArcGIS/rest/services/${layer[style]}/MapServer/tile/${zoom}/${y}/${x}`;
