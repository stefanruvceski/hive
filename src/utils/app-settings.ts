// App-wide preferences from Settings and how they are stored: one `settings` row per key, value as
// JSON. Pure, so the parsing rules are tested without a database.

import { defaultLogo, isLogoId, type LogoId } from '@/utils/logos';
import { defaultNumberFormat, type NumberFormat } from '@/utils/number-format';

export type Appearance = 'system' | 'dark' | 'light';
export type DateFormat = 'eu' | 'iso' | 'us';

export type AppSettings = {
  appearance: Appearance;
  /** Hive's logo, inside the app and (on Android) as its icon on the phone. */
  logo: LogoId;
  /** Show the Today section on Home (#33). */
  showToday: boolean;
  /** How every app writes dates. */
  dateFormat: DateFormat;
  /** How every app writes numbers: 1.234,56 or 1,234.56. */
  numberFormat: NumberFormat;
  /** The folder the backups are written to (a `file://` or content URI); null until chosen. */
  backupFolder: string | null;
  /** ISO time of the last backup written to the folder or shared; null = never. */
  lastBackup: string | null;
  /** Ids of the apps that ask for the phone's biometrics or passcode before they show. */
  lockedApps: readonly string[];
  /** The first-run card on Home was used or closed. */
  welcomeDone: boolean;
};

export type SettingRow = { key: string; value: string };

/** One changed setting, typed by key. */
export type SettingChange = {
  [K in keyof AppSettings]: { key: K; value: AppSettings[K] };
}[keyof AppSettings];

export const defaultAppSettings: AppSettings = {
  appearance: 'system',
  logo: defaultLogo,
  showToday: true,
  dateFormat: 'eu',
  numberFormat: defaultNumberFormat,
  backupFolder: null,
  lastBackup: null,
  lockedApps: [],
  welcomeDone: false,
};

export const appearances: readonly Appearance[] = ['system', 'dark', 'light'];
export const dateFormats: readonly DateFormat[] = ['eu', 'iso', 'us'];
export const numberFormats: readonly NumberFormat[] = ['sr', 'en'];

const isValid: { [K in keyof AppSettings]: (value: unknown) => value is AppSettings[K] } = {
  appearance: (value): value is Appearance => appearances.includes(value as Appearance),
  logo: isLogoId,
  showToday: (value): value is boolean => typeof value === 'boolean',
  dateFormat: (value): value is DateFormat => dateFormats.includes(value as DateFormat),
  numberFormat: (value): value is NumberFormat => numberFormats.includes(value as NumberFormat),
  backupFolder: (value): value is string | null => value === null || typeof value === 'string',
  lastBackup: (value): value is string | null => value === null || typeof value === 'string',
  lockedApps: (value): value is string[] =>
    Array.isArray(value) && value.every((id) => typeof id === 'string'),
  welcomeDone: (value): value is boolean => typeof value === 'boolean',
};

function isSettingKey(key: string): key is keyof AppSettings {
  return Object.hasOwn(isValid, key);
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Stored rows → settings. Missing, unknown or malformed values fall back to the defaults. */
export function parseAppSettings(rows: readonly SettingRow[]): AppSettings {
  const result: AppSettings = { ...defaultAppSettings };
  for (const row of rows) {
    if (!isSettingKey(row.key)) continue;
    const value = parseJson(row.value);
    if (isValid[row.key](value)) Object.assign(result, { [row.key]: value });
  }
  return result;
}

export function toSettingRow(change: SettingChange): SettingRow {
  return { key: change.key, value: JSON.stringify(change.value) };
}

export function applySettingChange(settings: AppSettings, change: SettingChange): AppSettings {
  return { ...settings, [change.key]: change.value };
}

/** What `Appearance.setColorScheme` expects: `unspecified` follows the phone. */
export function colorSchemeOverride(appearance: Appearance): 'light' | 'dark' | 'unspecified' {
  return appearance === 'system' ? 'unspecified' : appearance;
}

/** A date written the way the format writes it, e.g. 31.10.2026 / 2026-10-31 / 10/31/2026. */
export function formatDateExample(format: DateFormat, date: Date): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = String(date.getFullYear());
  if (format === 'iso') return `${year}-${month}-${day}`;
  if (format === 'us') return `${month}/${day}/${year}`;
  return `${day}.${month}.${year}`;
}
