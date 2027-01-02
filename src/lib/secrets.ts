// Keys and tokens the user gave Hive, in the phone's Keychain/Keystore (13 §2). Never in SQLite,
// backups, logs or the query cache: screens only learn whether one is there.
import { deleteItemAsync, getItemAsync, setItemAsync } from 'expo-secure-store';

/** Every secret Hive keeps, so "delete everything" can find them all. */
export const secretNames = [
  'health.intervals',
  'health.garmin',
  'health.garmin-personal',
  'health.coach',
  'feeder.tuya',
  'books.boox',
  'books.catalogs',
  'picco.box',
] as const;

export type SecretName = (typeof secretNames)[number];

export async function readSecret(name: SecretName): Promise<string | null> {
  return (await getItemAsync(name)) || null;
}

/** Null or an empty text forgets it. */
export async function writeSecret(name: SecretName, value: string | null): Promise<void> {
  const text = value?.trim();
  if (text) await setItemAsync(name, text);
  else await deleteItemAsync(name);
}

export async function forgetSecrets(): Promise<void> {
  await Promise.all(secretNames.map((name) => deleteItemAsync(name)));
}
