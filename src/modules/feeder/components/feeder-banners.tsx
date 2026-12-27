import { router } from 'expo-router';

import { showSnackbar } from '@/components/ui/snackbar';
import { serviceMessage } from '@/lib/service-error';

import { Banner } from './banner';
import { useApplyPlan } from './use-apply-plan';
import type { Feeder } from './use-feeder';
import type { LogRow } from '../data/log';
import { type Checked, useCheckLastChange } from '../data/plan-queries';
import { isPaused, readTime } from '../domain/home-summary';
import { readPlan } from '../domain/meal-plan';
import { resumePlan } from '../domain/plan-edits';

const checked: Record<Checked, string> = {
  saved: 'The feeder has the change.',
  'not-changed': 'The change didn’t reach the feeder. The schedule is as it was before.',
  'changed-elsewhere': 'The feeder now has another schedule. Look at it before you change it.',
};

type Props = {
  feeder: Feeder;
  /** The newest change of the schedule in the history. */
  lastChange: LogRow | null;
  /** Why the feeder could not be asked just now. */
  readError: unknown;
  now: Date;
};

/** What is wrong or unusual, on every screen of the feeder; the most important first. */
export function FeederBanners({ feeder, lastChange, readError, now }: Props) {
  const { apply, saving } = useApplyPlan(feeder);
  const check = useCheckLastChange();
  const { status, settings, plan } = feeder;
  const cat = settings.petName || 'The cat';
  const before = readPlan(settings.paused?.plan ?? null);
  return (
    <>
      {isPaused(settings.paused, status.plan) && plan && before ? (
        <Banner
          title="Paused"
          text={`${cat} gets no scheduled food until you resume.`}
          action={{
            label: 'Resume',
            disabled: saving,
            onPress: () =>
              void apply({ next: resumePlan(plan, before), note: 'Resumed', paused: null }),
          }}
          testID="feeder-paused"
        />
      ) : null}
      {status.signIn ? (
        <Banner
          title="Sign in to Tuya again"
          text="Hive can’t see the feeder any more. It keeps feeding by its own schedule."
          action={{ label: 'Sign in', onPress: () => router.push('/feeder/connect') }}
          testID="feeder-sign-in"
        />
      ) : null}
      {!status.signIn && readError ? (
        <Banner
          title="Not up to date"
          text={`${serviceMessage(readError, 'Tuya')} Last updated ${readTime(status.readAt, now)}.`}
          testID="feeder-old"
        />
      ) : null}
      {!status.signIn && !readError && !status.online ? (
        <Banner
          title="The feeder is offline"
          text="Hive can’t feed or change the schedule now. Check its power and Wi-Fi. What it knows, it still does by itself."
          testID="feeder-offline"
        />
      ) : null}
      {lastChange?.result === 'unknown' ? (
        <Banner
          title="The feeder hasn’t confirmed a change"
          text={`${lastChange.note}. It may still arrive.`}
          action={{
            label: 'Check again',
            disabled: check.isPending || saving,
            onPress: () =>
              check.mutate(undefined, {
                onSuccess: (result) =>
                  showSnackbar({
                    message: checked[result],
                    tone: result === 'saved' ? 'info' : 'error',
                  }),
                onError: (error) =>
                  showSnackbar({ message: serviceMessage(error, 'Tuya'), tone: 'error' }),
              }),
          }}
          testID="feeder-unconfirmed"
        />
      ) : null}
    </>
  );
}
