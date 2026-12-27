// Factory reset, the one command that can't be undone.
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { readBeforeSending } from './feed-queries';
import { planScope, refreshLocal } from './keys';
import { addLog, setLogResult } from './log';
import { forgetOverrides, storedOverrides } from './overrides';
import { writeSettings } from './settings-queries';
import { sendCommand, TuyaError } from './tuya-client';

/** What the user has to type first. */
export const RESET_WORD = 'RESET';

export function useFactoryReset() {
  const queryClient = useQueryClient();
  return useMutation({
    networkMode: 'always',
    retry: false,
    scope: planScope,
    mutationFn: async (typed: string): Promise<'sent' | 'unknown'> => {
      if (typed !== RESET_WORD) throw new Error('The reset was not confirmed.');
      const { plan } = await readBeforeSending();
      // With the schedule in it, so it can be sent again once the feeder is back.
      const logId = addLog({
        kind: 'reset',
        result: 'unknown',
        note: 'Factory reset',
        planBefore: plan,
        oneDay: storedOverrides().length > 0,
      });
      try {
        await sendCommand({ code: 'factory_reset', value: true });
      } catch (error) {
        if (!(error instanceof TuyaError)) throw error;
        if (error.problem === 'refused' || error.signIn) {
          setLogResult(logId, 'failed');
          throw error;
        }
        return 'unknown';
      }
      setLogResult(logId, 'sent');
      // There is no schedule left to put anything back into.
      forgetOverrides(storedOverrides().map(({ id }) => id));
      writeSettings({ paused: null });
      return 'sent';
    },
    onSettled: () => refreshLocal(queryClient),
  });
}
