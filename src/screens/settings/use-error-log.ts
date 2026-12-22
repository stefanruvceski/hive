import { queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { Platform, Share } from 'react-native';

import { showSnackbar } from '@/components/ui/snackbar';
import { getAppInfo } from '@/lib/app-info';
import { clearErrorLog, logAppError, readErrorLog } from '@/lib/error-log';

import { problemReport } from './problem-report';

export const errorLogKeys = { all: ['error-log'] as const };

const errorLogQuery = () =>
  queryOptions({
    queryKey: errorLogKeys.all,
    queryFn: async () => readErrorLog(),
    // Written from anywhere in the app, without telling this query.
    staleTime: 0,
  });

/** The errors noted on the phone, and what the user can do with them. */
export function useErrorLog() {
  const queryClient = useQueryClient();
  const { data } = useQuery(errorLogQuery());

  const share = async () => {
    try {
      const phone = { os: Platform.OS, version: Platform.Version };
      await Share.share({ message: problemReport(getAppInfo(), phone, readErrorLog()) });
    } catch (error) {
      logAppError('report', error);
      showSnackbar({ message: "Couldn't open the share sheet. Try again.", tone: 'error' });
    }
  };

  const clear = async () => {
    try {
      clearErrorLog();
      showSnackbar({ message: 'The error log is empty.' });
    } catch (error) {
      logAppError('error-log', error);
    }
    await queryClient.invalidateQueries({ queryKey: errorLogKeys.all });
  };

  return { count: data?.length ?? 0, share: () => void share(), clear: () => void clear() };
}
