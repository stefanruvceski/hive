import {
  aggregateGroupByPeriod,
  ExerciseType,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  insertRecords,
  openHealthConnectSettings,
  type Permission,
  readRecords,
  type RecordType,
  requestPermission,
  SdkAvailabilityStatus,
} from 'react-native-health-connect';

import type { PhoneWorkout } from './health-connect';
import { readPhoneHealth, type PhoneHealth } from '../domain/phone-health';

export type { PhoneWorkout };

const readable = [
  'Steps',
  'SleepSession',
  'Weight',
  'HeartRateVariabilityRmssd',
  'RestingHeartRate',
] as const satisfies RecordType[];

const wanted: Permission[] = [
  ...readable.map((recordType): Permission => ({ accessType: 'read', recordType })),
  { accessType: 'write', recordType: 'ExerciseSession' },
];

export async function hasPhoneHealth(): Promise<boolean> {
  return (await getSdkStatus()) === SdkAvailabilityStatus.SDK_AVAILABLE && (await initialize());
}

type Granted = readonly { accessType: string; recordType: string }[];

const may = (granted: Granted, accessType: 'read' | 'write', recordType: RecordType) =>
  granted.some((entry) => entry.accessType === accessType && entry.recordType === recordType);

export async function requestPhoneHealth(): Promise<boolean> {
  if (!(await hasPhoneHealth())) return false;
  const granted = await requestPermission(wanted);
  return readable.some((type) => may(granted, 'read', type));
}

type Range = { operator: 'between'; startTime: string; endTime: string };

async function all<T extends RecordType>(granted: Granted, type: T, timeRangeFilter: Range) {
  const records: Awaited<ReturnType<typeof readRecords<T>>>['records'] = [];
  if (!may(granted, 'read', type)) return records;
  let pageToken: string | undefined;
  do {
    const page = await readRecords(type, {
      timeRangeFilter,
      ...(pageToken ? { pageToken } : {}),
    });
    records.push(...page.records);
    pageToken = page.pageToken;
  } while (pageToken && records.length < 20_000);
  return records;
}

export async function readPhoneHealthDays(days: number): Promise<PhoneHealth | null> {
  if (!(await hasPhoneHealth())) return null;
  const granted = await getGrantedPermissions();
  if (!readable.some((type) => may(granted, 'read', type))) return null;
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  const range: Range = {
    operator: 'between',
    startTime: start.toISOString(),
    endTime: now.toISOString(),
  };
  const [steps, sleep, weights, hrv, restingHr] = await Promise.all([
    may(granted, 'read', 'Steps')
      ? aggregateGroupByPeriod({
          recordType: 'Steps',
          timeRangeFilter: range,
          timeRangeSlicer: { period: 'DAYS', length: 1 },
        })
      : [],
    all(granted, 'SleepSession', range),
    all(granted, 'Weight', range),
    all(granted, 'HeartRateVariabilityRmssd', range),
    all(granted, 'RestingHeartRate', range),
  ]);
  return readPhoneHealth({
    steps: steps.map((day) => ({ startTime: day.startTime, count: day.result.COUNT_TOTAL })),
    sleep,
    weights: weights.map(({ time, weight }) => ({ time, kg: weight.inKilograms })),
    hrv: hrv.map(({ time, heartRateVariabilityMillis }) => ({
      time,
      value: heartRateVariabilityMillis,
    })),
    restingHr: restingHr.map(({ time, beatsPerMinute }) => ({ time, value: beatsPerMinute })),
  });
}

export async function writePhoneWorkouts(workouts: readonly PhoneWorkout[]): Promise<boolean> {
  if (workouts.length === 0 || !(await hasPhoneHealth())) return false;
  if (!may(await getGrantedPermissions(), 'write', 'ExerciseSession')) return false;
  await insertRecords(
    workouts.map((workout) => ({
      recordType: 'ExerciseSession' as const,
      exerciseType: ExerciseType.STRENGTH_TRAINING,
      startTime: workout.start.toISOString(),
      endTime: workout.end.toISOString(),
      title: workout.title,
      notes: workout.notes,
      // The same workout written again replaces the first one.
      metadata: { clientRecordId: `hive-${workout.id}` },
    })),
  );
  return true;
}

export const openPhoneHealthSettings = (): void => openHealthConnectSettings();
