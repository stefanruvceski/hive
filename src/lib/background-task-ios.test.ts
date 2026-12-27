import { canWorkInBackground, defineBackgroundTask, setBackgroundTask } from './background-task';

// The library is not in the iOS app, so touching it there would stop Hive from starting.
jest.mock('expo-background-task', () => {
  throw new Error('not on iOS');
});
jest.mock('expo-task-manager', () => {
  throw new Error('not on iOS');
});

it('does nothing outside Android', async () => {
  const run = jest.fn(async () => undefined);
  defineBackgroundTask(run);
  await setBackgroundTask(true);
  expect(canWorkInBackground).toBe(false);
  expect(run).not.toHaveBeenCalled();
});
