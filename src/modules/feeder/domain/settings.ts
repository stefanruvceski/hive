// What the user set for the feeder. Pure. Portion sizes and the daily limit have no defaults: Hive
// does not decide how much a cat eats.
import { isIsoDate } from '@/utils/iso-date';
import { isObject, number, object, text } from '@/utils/json';

import { readPlan } from './meal-plan';

export const sizeNames = ['snack', 'normal', 'large'] as const;
export type SizeName = (typeof sizeNames)[number];

export type Settings = {
  petName: string;
  /** The quick buttons; one without a number is not shown. */
  sizes: Record<SizeName, number | null>;
  /** Portions a day; more than this asks first. */
  dailyLimit: number | null;
  /** The schedule from before "Pause"; null when Hive did not pause it. */
  paused: { at: string; plan: string } | null;
  /** The user's own estimate of how many portions a full feeder holds, and the day it was filled. */
  refill: { portions: number; filledOn: string } | null;
  /** Whether Hive looks at the feeder while it is closed. */
  backgroundChecks: boolean;
};

export const defaultSettings: Settings = {
  petName: '',
  sizes: { snack: null, normal: null, large: null },
  dailyLimit: null,
  paused: null,
  refill: null,
  backgroundChecks: false,
};

export type SettingsRow = { [K in keyof Settings]: { key: K; value: Settings[K] } }[keyof Settings];

/** The largest number a setting takes; the feeder's own limit is checked when feeding. */
export const MAX_SETTING = 999;

/** A whole number of portions, or null. */
export function portionCount(value: unknown): number | null {
  const count = number(value);
  return count !== null && Number.isInteger(count) && count >= 1 && count <= MAX_SETTING
    ? count
    : null;
}

/** The stored rows as settings. They can come from a backup file, so each value is looked at. */
export function readSettings(rows: readonly { key: string; value: unknown }[]): Settings {
  const stored = new Map(rows.map(({ key, value }) => [key, value]));
  const sizes = object(stored.get('sizes'));
  const paused = object(stored.get('paused'));
  const refill = object(stored.get('refill'));
  const [pausedAt, plan] = [text(paused['at']), paused['plan']];
  const [filledOn, full] = [text(refill['filledOn']), portionCount(refill['portions'])];
  return {
    petName: text(stored.get('petName'))?.trim() ?? defaultSettings.petName,
    sizes: {
      snack: portionCount(sizes['snack']),
      normal: portionCount(sizes['normal']),
      large: portionCount(sizes['large']),
    },
    dailyLimit: portionCount(stored.get('dailyLimit')),
    paused:
      isObject(stored.get('paused')) && pausedAt && typeof plan === 'string' && readPlan(plan)
        ? { at: pausedAt, plan }
        : null,
    refill: filledOn && isIsoDate(filledOn) && full ? { portions: full, filledOn } : null,
    backgroundChecks: stored.get('backgroundChecks') === true,
  };
}

/** What a typed number means: null for an empty field, `false` for one that is no amount. */
export function typedPortions(typed: string, max = MAX_SETTING): number | null | false {
  const value = typed.trim();
  if (value === '') return null;
  const count = /^\d{1,3}$/.test(value) ? Number(value) : 0;
  return count >= 1 && count <= max ? count : false;
}
