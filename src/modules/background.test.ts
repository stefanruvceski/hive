import { readyWithoutScreens } from '@/lib/db/upgrade';
import { logAppError } from '@/lib/error-log';

import { runInBackground } from './background';
import { checkInBackground } from './feeder/data/background-check';

jest.mock('@/lib/db/upgrade', () => ({ readyWithoutScreens: jest.fn(() => true) }));
jest.mock('@/lib/error-log', () => ({ logAppError: jest.fn() }));
jest.mock('./feeder/data/background-check', () => ({
  checkInBackground: jest.fn(async () => undefined),
}));

beforeEach(() => jest.clearAllMocks());

it('does nothing while an app update still has to change the database', async () => {
  jest.mocked(readyWithoutScreens).mockReturnValueOnce(false);
  await runInBackground();
  expect(checkInBackground).not.toHaveBeenCalled();
});

it('keeps an app’s failure in the log', async () => {
  const problem = new Error('broken');
  jest.mocked(checkInBackground).mockRejectedValueOnce(problem);
  await expect(runInBackground()).resolves.toBeUndefined();
  expect(logAppError).toHaveBeenCalledWith('background feeder', problem);
});
