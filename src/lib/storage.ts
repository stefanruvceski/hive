import { databaseFiles, listSnapshots } from '@/lib/db/snapshots';

export type StorageUsed = {
  /** The database with everything in it, in bytes. */
  database: number;
  /** The copies Hive keeps on the phone, in bytes. */
  copies: number;
  copyCount: number;
};

/** What Hive's data takes on the phone. Backups in the user's folder are not counted. */
export function storageUsed(): StorageUsed {
  const copies = listSnapshots();
  return {
    database: databaseFiles().reduce((sum, file) => sum + file.size, 0),
    copies: copies.reduce((sum, copy) => sum + copy.bytes, 0),
    copyCount: copies.length,
  };
}
