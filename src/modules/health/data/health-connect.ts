// Health Connect exists on Android only (health-connect.android.ts). This is every other platform;
// Apple Health would get its own `.ios.ts` with the same functions.
import type { PhoneHealth } from '../domain/phone-health';

export type PhoneWorkout = {
  id: string;
  title: string;
  notes: string;
  start: Date;
  end: Date;
};

export const hasPhoneHealth = async (): Promise<boolean> => false;

/** Asks for everything Health can use; true when at least one thing may be read. */
export const requestPhoneHealth = async (): Promise<boolean> => false;

/** Null when it is not there or nothing is allowed. */
export const readPhoneHealthDays = async (_days: number): Promise<PhoneHealth | null> => null;

/** Whether the workouts were written. */
export const writePhoneWorkouts = async (_workouts: readonly PhoneWorkout[]): Promise<boolean> =>
  false;

export const openPhoneHealthSettings = (): void => undefined;
