// Where in a catalog a screen is. The address comes from a feed and may be long, and a route param can be
// written by anyone who opens a link to Hive, so the route only carries an id and the address waits here.
import { newId } from '@/utils/ids';

type Place = { catalog: string; url: string; title: string };

const places = new Map<string, Place>();
/** More than anyone goes deep in one go; the oldest is forgotten first. */
const MOST = 50;

export function rememberPlace(place: Place): string {
  const id = newId();
  places.set(id, place);
  const [oldest] = places.keys();
  if (places.size > MOST && oldest) places.delete(oldest);
  return id;
}

/** Null after Hive was started again, or for a link someone made up: the catalog's first page then. */
export function placeAt(id: string | undefined, catalog: string): Place | null {
  const place = id ? places.get(id) : undefined;
  return place?.catalog === catalog ? place : null;
}
