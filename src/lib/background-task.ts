// Work while Hive is closed. Android only (ADR 0010): the library is not in the iOS app at all, so
// here nothing is defined and nothing is planned.

export const canWorkInBackground: boolean = false;

export const defineBackgroundTask = (_run: () => Promise<void>): void => undefined;

export const setBackgroundTask = async (_on: boolean): Promise<void> => undefined;
