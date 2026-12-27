import { registerTaskAsync, unregisterTaskAsync } from 'expo-background-task';
import { defineTask } from 'expo-task-manager';

import * as android from './background-task.android';
import { logAppError } from './error-log';

jest.mock('expo-background-task', () => ({
  BackgroundTaskResult: { Success: 1, Failed: 2 },
  registerTaskAsync: jest.fn(async () => undefined),
  unregisterTaskAsync: jest.fn(async () => undefined),
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('./error-log', () => ({ logAppError: jest.fn() }));

beforeEach(() => jest.clearAllMocks());

const defined = () => jest.mocked(defineTask).mock.calls[0]?.[1] as () => Promise<unknown>;

it('is there as soon as it is defined, and says how it went', async () => {
  const run = jest.fn(async () => undefined);
  android.defineBackgroundTask(run);
  expect(run).not.toHaveBeenCalled();
  await expect(defined()()).resolves.toBe(1);
  expect(run).toHaveBeenCalledTimes(1);
});

it('keeps a failure in the log and lets Android plan the next run', async () => {
  const problem = new Error('no database');
  android.defineBackgroundTask(async () => {
    throw problem;
  });
  await expect(defined()()).resolves.toBe(2);
  expect(logAppError).toHaveBeenCalledWith('background', problem);
});

it('ends with the last wish, also when they come at once', async () => {
  const order: string[] = [];
  jest.mocked(registerTaskAsync).mockImplementation(async () => {
    await Promise.resolve();
    order.push('on');
  });
  jest.mocked(unregisterTaskAsync).mockImplementation(async () => void order.push('off'));
  await Promise.all([android.setBackgroundTask(true), android.setBackgroundTask(false)]);
  expect(order).toEqual(['on', 'off']);
  expect(registerTaskAsync).toHaveBeenCalledWith('hive-background', { minimumInterval: 30 });
});
