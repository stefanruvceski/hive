// Files an app keeps beside the database, each app in a folder of its own. They are not in a backup,
// and "Delete all data" takes them all.
import { Directory, Paths } from 'expo-file-system';

const root = () => new Directory(Paths.document, 'kept');

/** The folder of one app, made when it is not there yet. */
export function keptFolder(app: string): Directory {
  const folder = new Directory(root(), app);
  if (!folder.exists) folder.create({ intermediates: true, idempotent: true });
  return folder;
}

export function deleteKeptFiles(): void {
  const all = root();
  if (all.exists) all.delete();
}
